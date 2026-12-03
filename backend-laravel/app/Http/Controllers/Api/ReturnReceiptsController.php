<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ReturnReceipt;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReturnReceiptsController extends Controller
{
    public function index(Request $request)
    {
        if ($denied = $this->ensureCan($request, 'accountability.manage')) return $denied;
        $data = $request->validate([
            'id' => ['sometimes', 'integer', 'min:1'], 'request_id' => ['sometimes', 'integer', 'min:1'],
            'search' => ['nullable', 'string', 'max:255'], 'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => array_filter(['nullable', 'date_format:Y-m-d', $request->filled('date_from') ? 'after_or_equal:date_from' : null]),
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        if (!empty($data['request_id'])) {
            $record = DB::table('asset_return')->where('maintenance_log_id', $data['request_id'])->first();
            abort_unless($record, 404, 'Return request not found.');
            return response()->json(['source' => app(ReturnReceipt::class)->source($record)]);
        }
        abort_unless(Schema::hasTable('return_receipts'), 503, 'The RRSP database migration has not been installed.');
        if (!empty($data['id'])) {
            $receipt = DB::table('return_receipts')->where('id', $data['id'])->first();
            abort_unless($receipt, 404, 'RRSP not found.');
            return response()->json(['id' => (int) $receipt->id, 'receipt' => json_decode($receipt->payload, true, 512, JSON_THROW_ON_ERROR)]);
        }
        $query = DB::table('return_receipts');
        if (!empty($data['search'])) $query->where(function ($q) use ($data) {
            foreach (['receipt_number', 'ics_number', 'end_user', 'property_number'] as $column) $q->orWhere($column, 'like', '%'.$data['search'].'%');
        });
        if (!empty($data['date_from'])) $query->where('receipt_date', '>=', $data['date_from']);
        if (!empty($data['date_to'])) $query->where('receipt_date', '<=', $data['date_to']);
        return response()->json($query->orderByDesc('id')->paginate(10, ['id', 'maintenance_log_id', 'receipt_number', 'receipt_date', 'ics_number', 'end_user', 'property_number']));
    }
}
