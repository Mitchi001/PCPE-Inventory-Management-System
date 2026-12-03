<?php
namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AuditTrailQuery
{
    public function search(Request $request)
    {
        $data = $request->validate(['search' => ['nullable', 'string', 'max:200'], 'action' => ['nullable', 'string', 'max:200'], 'from' => ['nullable', 'date_format:Y-m-d'], 'to' => ['nullable', 'date_format:Y-m-d'], 'per_page' => ['nullable', 'integer', 'in:10,25,50']]);
        abort_if(!empty($data['from']) && !empty($data['to']) && $data['from'] > $data['to'], 422, 'The end date must be on or after the start date.');
        $details = Schema::hasColumn('audit_trail', 'details') ? 'at.details' : DB::raw('NULL as details');
        $query = DB::table('audit_trail as at')->leftJoin('user as u', 'u.user_id', '=', 'at.user_id')->select('at.audit_trail_id', 'at.action', 'at.timestamp', 'at.user_id', 'u.username', $details);
        if (!empty($data['search'])) $query->where(function ($q) use ($data) { $q->where('u.username', 'like', '%'.$data['search'].'%')->orWhere('at.action', 'like', '%'.$data['search'].'%'); });
        if (!empty($data['action'])) $query->where('at.action', 'like', '%'.$data['action'].'%');
        if (!empty($data['from'])) $query->where('at.timestamp', '>=', CarbonImmutable::createFromFormat('!Y-m-d', $data['from'], 'Asia/Manila')->utc()->format('Y-m-d H:i:s'));
        if (!empty($data['to'])) $query->where('at.timestamp', '<', CarbonImmutable::createFromFormat('!Y-m-d', $data['to'], 'Asia/Manila')->addDay()->utc()->format('Y-m-d H:i:s'));
        return $query->orderByDesc('at.timestamp')->orderByDesc('at.audit_trail_id')->paginate($data['per_page'] ?? 25, ['*'], 'page', max(1, (int) $request->query('page', 1)));
    }
}
