<?php
namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class HelperInvitation
{
    public function offices(object $session): array
    {
        $query = DB::table('office')->select('office_id', 'office_name')->orderBy('office_name');
        return app(InventorySessionScope::class)->apply($query, $session, 'office_id')->get()->all();
    }

    public function create(object $session, int $officeId, string $name, int $hours, int $userId, bool $shared = false): array
    {
        abort_unless(in_array((int) $session->status_id, [12, 13, 16], true), 422, 'This inventory session is closed.');
        abort_unless(in_array($officeId, array_map(fn ($office) => (int) $office->office_id, $this->offices($session)), true), 422, 'Helper office must be inside the session scope.');
        abort_if((!$shared && trim($name) === '') || mb_strlen($name) > 120 || $hours < 1 || $hours > 168, 422, 'Enter a helper name and an expiry between 1 and 168 hours.');
        $token = bin2hex(random_bytes(32));
        $id = DB::table('inventory_helper_invitation')->insertGetId([
            'inventory_count_session_id' => $session->inventory_count_session_id,
            'office_id' => $officeId, 'helper_name' => trim($name), 'token_hash' => hash('sha256', $token),
            'created_by_user_id' => $userId, 'expires_at' => now()->addHours($hours), 'created_at' => now(), 'updated_at' => now(),
        ]);
        return ['invitation_id' => $id, 'qr_code' => 'PCPE_HELPER:'.$token];
    }

    public function createScope(object $session, int $officeId, int $hours, int $userId): array
    {
        return $this->create($session, $officeId, '', $hours, $userId, true);
    }

    public function sessionScope(object $invitation): ?object
    {
        if (!Schema::hasTable('inventory_helper_session_scope')) return null;
        $binding = DB::table('inventory_helper_session_scope')->where('invitation_id', $invitation->id)->first();
        if (!$binding) return null;
        $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', $binding->scope_session_id)->first();
        abort_unless($scope && in_array((int) $scope->status_id, [12, 13, 16], true), 403, 'This helper session is closed.');
        abort_unless(count($this->offices($scope)) > 0, 403, 'This helper session has no offices in its scope.');
        return $scope;
    }

    public function createSessionScope(object $inventory, object $scope, int $hours, int $userId): array
    {
        abort_unless($inventory->scope_type === 'all' && in_array((int) $inventory->status_id, [12, 13, 16], true), 422, 'Start or continue the main inventory first.');
        abort_unless(in_array($scope->scope_type, ['office', 'department'], true) && in_array((int) $scope->status_id, [12, 13, 16], true), 422, 'Select an open helper session with an office or department scope.');
        $offices = $this->offices($scope);
        abort_unless(count($offices), 422, 'The helper session scope has no offices.');
        return DB::transaction(function () use ($inventory, $scope, $hours, $userId, $offices) {
            $invite = $this->createScope($inventory, (int) $offices[0]->office_id, $hours, $userId);
            DB::table('inventory_helper_session_scope')->insert(['invitation_id' => $invite['invitation_id'], 'scope_session_id' => $scope->inventory_count_session_id, 'encrypted_qr' => \Illuminate\Support\Facades\Crypt::encryptString($invite['qr_code'])]);
            return $invite;
        });
    }

    public function invitation(string $qr, bool $lock = false): object
    {
        abort_unless(preg_match('/^PCPE_HELPER:([a-f0-9]{64})$/', trim($qr), $match), 422, 'Scan a scoped helper invitation from your clerk. Old session QR codes cannot grant helper access.');
        $query = DB::table('inventory_helper_invitation')->where('token_hash', hash('sha256', $match[1]));
        $row = ($lock ? $query->lockForUpdate() : $query)->first();
        abort_unless($row, 404, 'Invitation not found.');
        abort_if($row->revoked_at || now()->gte($row->expires_at), 403, 'This invitation has expired or was revoked. Ask the clerk for a new invitation.');
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $row->inventory_count_session_id)->first();
        abort_unless($session && in_array((int) $session->status_id, [12, 13, 16], true), 403, 'This inventory session is closed.');
        $scope = $this->sessionScope($row);
        if ($scope) return $row;
        abort_unless(in_array((int) $row->office_id, array_map(fn ($office) => (int) $office->office_id, $this->offices($session)), true), 403, 'The assigned office is no longer in the session scope.');
        return $row;
    }

    public function preview(string $qr): array
    {
        $row = $this->invitation($qr);
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $row->inventory_count_session_id)->first();
        $scope = $this->sessionScope($row);
        return ['helper_scope_status_id' => $scope->status_id ?? null, 'scope_session_name' => $scope->session_name ?? null, 'requires_helper_name' => $row->helper_name === '', 'helper_name' => $row->helper_name, 'session_name' => $session->session_name, 'office_name' => $scope ? implode(', ', array_column($this->offices($scope), 'office_name')) : DB::table('office')->where('office_id', $row->office_id)->value('office_name'), 'status_id' => $session->status_id, 'expires_at' => $row->expires_at];
    }

    public function join(string $qr, string $deviceId, string $name = ''): array
    {
        abort_if(trim($deviceId) === '' || strlen($deviceId) > 191, 422, 'A valid device identity is required.');
        return DB::transaction(function () use ($qr, $deviceId, $name) {
            $row = $this->invitation($qr, true);
            if ($row->helper_name === '') return $this->joinScope($row, $deviceId, $name);
            $helper = $row->inventory_session_helper_id ? DB::table('inventory_session_helper')->where('inventory_session_helper_id', $row->inventory_session_helper_id)->first() : null;
            abort_if($helper && $helper->device_id !== $deviceId, 409, 'This invitation has already been joined on another device.');
            $token = bin2hex(random_bytes(32));
            $payload = ['helper_name' => $row->helper_name, 'device_id' => $deviceId, 'token_hash' => hash('sha256', $token), 'last_seen_at' => now(), 'updated_at' => now()];
            if ($helper) {
                $id = $helper->inventory_session_helper_id;
                DB::table('inventory_session_helper')->where('inventory_session_helper_id', $id)->update($payload);
            } else {
                // Existing schemas permit one helper per session/device. Rotate that identity instead of duplicating it.
                $existing = DB::table('inventory_session_helper')->where('inventory_count_session_id', $row->inventory_count_session_id)->where('device_id', $deviceId)->first();
                if ($existing) {
                    abort_if($existing->helper_name !== $row->helper_name, 409, 'This device is already registered to another helper for this session. Use that helper identity or a different device.');
                    $id = $existing->inventory_session_helper_id;
                    DB::table('inventory_helper_invitation')->where('inventory_session_helper_id', $id)->update(['revoked_at' => now(), 'inventory_session_helper_id' => null]);
                    DB::table('inventory_session_helper')->where('inventory_session_helper_id', $id)->update($payload);
                } else {
                    $id = DB::table('inventory_session_helper')->insertGetId($payload + ['inventory_count_session_id' => $row->inventory_count_session_id, 'created_at' => now()]);
                }
                DB::table('inventory_helper_invitation')->where('id', $row->id)->update(['inventory_session_helper_id' => $id, 'updated_at' => now()]);
            }
            DB::table('inventory_helper_scope_member')->updateOrInsert(['inventory_session_helper_id' => $id], ['invitation_id' => $row->id]);
            $session = (array) DB::table('inventory_count_session')->where('inventory_count_session_id', $row->inventory_count_session_id)->first();
            $session['helper_office_id'] = $row->office_id;
            $session['helper_office_name'] = DB::table('office')->where('office_id', $row->office_id)->value('office_name');
            return ['helper_token' => $token, 'helper' => ['helper_name' => $row->helper_name, 'inventory_session_helper_id' => $id], 'joined_session_id' => $row->inventory_count_session_id, 'joined_session' => $session];
        });
    }

    private function joinScope(object $invitation, string $deviceId, string $name): array
    {
        $name = trim($name);
        abort_if($name === '' || mb_strlen($name) > 120, 422, 'Enter your name (up to 120 characters) to join this scope.');
        $helper = DB::table('inventory_session_helper')->where('inventory_count_session_id', $invitation->inventory_count_session_id)->where('device_id', $deviceId)->lockForUpdate()->first();
        abort_if($helper && $helper->helper_name !== $name, 409, 'This device already has a helper name for this inventory. Use the same name to preserve scan history.');
        $token = bin2hex(random_bytes(32));
        $payload = ['helper_name' => $name, 'device_id' => $deviceId, 'token_hash' => hash('sha256', $token), 'last_seen_at' => now(), 'updated_at' => now()];
        if ($helper) {
            $id = $helper->inventory_session_helper_id;
            DB::table('inventory_session_helper')->where('inventory_session_helper_id', $id)->update($payload);
            DB::table('inventory_helper_invitation')->where('inventory_session_helper_id', $id)->update(['inventory_session_helper_id' => null, 'revoked_at' => now()]);
        } else {
            $id = DB::table('inventory_session_helper')->insertGetId($payload + ['inventory_count_session_id' => $invitation->inventory_count_session_id, 'created_at' => now()]);
        }
        DB::table('inventory_helper_scope_member')->updateOrInsert(['inventory_session_helper_id' => $id], ['invitation_id' => $invitation->id]);
        $session = (array) DB::table('inventory_count_session')->where('inventory_count_session_id', $invitation->inventory_count_session_id)->first();
        $session['helper_office_id'] = $invitation->office_id;
        $session['helper_office_name'] = DB::table('office')->where('office_id', $invitation->office_id)->value('office_name');
        $scope = $this->sessionScope($invitation);
        if ($scope) {
            $session['helper_office_name'] = implode(', ', array_column($this->offices($scope), 'office_name'));
            $session['helper_scope_session_name'] = $scope->session_name;
            $session['helper_scope_status_id'] = (int) $scope->status_id;
        }
        return ['helper_token' => $token, 'helper' => ['helper_name' => $name, 'inventory_session_helper_id' => $id], 'joined_session_id' => $invitation->inventory_count_session_id, 'joined_session' => $session];
    }

    public function context(string $token): ?object
    {
        if (!$token || !Schema::hasTable('inventory_helper_invitation')) return null;
        $row = DB::table('inventory_session_helper as h')->join('inventory_helper_scope_member as m', 'm.inventory_session_helper_id', '=', 'h.inventory_session_helper_id')->join('inventory_helper_invitation as i', 'i.id', '=', 'm.invitation_id')
            ->join('inventory_count_session as s', 's.inventory_count_session_id', '=', 'h.inventory_count_session_id')
            ->join('office as o', 'o.office_id', '=', 'i.office_id')
            ->where('h.token_hash', hash('sha256', $token))->whereNull('i.revoked_at')->where('i.expires_at', '>', now())->whereIn('s.status_id', [12, 13, 16])
            ->select('h.*', 'i.id as invitation_id', 'i.office_id as helper_office_id', 'o.office_name as helper_office_name')->first();
        if ($row) {
            try { $scope = $this->sessionScope((object) ['id' => $row->invitation_id]); } catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { return null; }
            if ($scope) {
                $row->helper_scope_status_id = (int) $scope->status_id;
                $row->helper_scope_office_ids = array_map(fn ($office) => (int) $office->office_id, $this->offices($scope));
                $row->helper_office_name = implode(', ', array_column($this->offices($scope), 'office_name'));
                return $row;
            }
            $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $row->inventory_count_session_id)->first();
            if (!in_array((int) $row->helper_office_id, array_map(fn ($office) => (int) $office->office_id, $this->offices($session)), true)) return null;
        }
        return $row;
    }
}
