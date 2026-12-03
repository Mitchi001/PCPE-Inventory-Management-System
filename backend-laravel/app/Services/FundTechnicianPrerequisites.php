<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

/** Read-only deployed schema and reference checks. Never provisions or discovers rows. */
class FundTechnicianPrerequisites
{
    public function assertTechnicianSchema(): void
    {
        $this->assertTables(['user', 'user_type']);
    }

    public function requiredRoleId(string $role): int
    {
        $this->assertTables(['user_type']);
        $id = (int) DB::table('user_type')->where('role', $role)->value('user_type_id');
        abort_unless($id > 0, 503, 'Fund/technician reference-data prerequisite missing: '.$role.'. Ask the administrator to verify controlled reference provisioning; no automatic provisioning was attempted.');

        return $id;
    }

    public function assertFunds(): void
    {
        $this->assertTables(['fund_source', 'asset', 'asset_batch']);
        foreach (['GF', 'STF'] as $code) {
            abort_unless(DB::table('fund_source')->where('fund_code', $code)->exists(), 503,
                'Fund/technician reference-data prerequisite missing: '.$code.'. Ask the administrator to verify controlled reference provisioning; no automatic provisioning was attempted.');
        }

        // The former discovery predicate is retained as a read-only consistency check.
        // It never changes asset/batch values or inserts discovered reference rows.
        $codes = collect();
        foreach (['asset', 'asset_batch'] as $table) {
            $codes = $codes->merge(DB::table($table)->whereNotNull('fund_source')
                ->where('fund_source', '<>', '')->distinct()->pluck('fund_source'));
        }
        $codes = $codes->map(static function ($code): string {
            $normalized = strtoupper(trim((string) preg_replace('/\s+/', '', (string) $code)));

            return preg_match('/^[A-Z0-9-]{1,10}$/', $normalized) ? $normalized : '';
        })->filter()->unique();
        foreach ($codes as $code) {
            abort_unless(DB::table('fund_source')->where('fund_code', $code)->exists(), 503,
                'Fund/technician reference-data prerequisite missing for an asset/batch fund code. Ask the administrator to review controlled reconciliation; no automatic discovery/backfill was attempted.');
        }
    }

    private function assertTables(array $tables): void
    {
        try {
            app(InventorySchemaPrerequisites::class)->assertTables($tables);
        } catch (HttpExceptionInterface $error) {
            if ($error->getStatusCode() !== 503) {
                throw $error;
            }
            abort(503, str_replace('Inventory deployment/schema mismatch',
                'Fund/technician deployment/schema mismatch', $error->getMessage()));
        }
    }
}
