<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SharedReportReview
{
    public function holders(array $assetIds, bool $lock = false): Collection
    {
        if (!Schema::hasTable('issuance') || !Schema::hasColumn('issuance', 'accountability_document_id')
            || !Schema::hasTable('accountability_document')) return collect();
        $query = DB::table('issuance as i')->leftJoin('accountability_document as d', 'd.accountability_document_id', '=', 'i.accountability_document_id')
            ->leftJoin('user as u', 'u.user_id', '=', 'd.issued_to_user_id')
            ->where('i.status_id', 2)->whereIn('i.asset_id', $assetIds);
        if ($lock) $query->lockForUpdate();
        return $query->get(['i.asset_id', 'd.issued_to_user_id as recipient_id', 'u.user_id', 'u.first_name', 'u.last_name'])->groupBy('asset_id');
    }

    public function suggestion(array $rows, ?Collection $holders = null): array
    {
        $holders ??= $this->holders(array_column($rows, 'asset_id'));
        $identities = [];
        $unresolved = false;
        foreach ($rows as $row) {
            $assetHolders = $holders->get($row['asset_id'], collect());
            if ($assetHolders->isEmpty()) $unresolved = true;
            foreach ($assetHolders as $holder) {
                $first = trim($holder->first_name ?? '');
                $last = trim($holder->last_name ?? '');
                if (!$holder->user_id || $first === '' || $last === '') { $unresolved = true; continue; }
                $identities[(int) $holder->user_id] = $first.' '.$last;
            }
        }
        $state = count($identities) === 1 && !$unresolved ? 'single' : ($identities ? 'conflict' : 'missing');
        return ['state' => $state, 'user_id' => $state === 'single' ? array_key_first($identities) : null,
            'name' => $state === 'single' ? reset($identities) : null];
    }

    public function clerkFinancials(array $row, ?array $previous, array $item, string $form): array
    {
        foreach (['depreciation', 'impairment'] as $field) {
            if (isset($item[$field])) abort_unless($previous && isset($previous[$field]) && (float) $item[$field] === (float) $previous[$field],
                422, 'Only the Property Custodian can enter or change depreciation and impairment. Submit the report for custodian review.');
        }
        $sameBasis = $previous && $this->sameCost($previous['asset_value'] ?? null, $row['asset_value'] ?? null)
            && ($previous['date_acquired'] ?? null) === ($row['date_acquired'] ?? null)
            && ($previous['form_type'] ?? $form) === $form;
        $row['depreciation'] = $form === 'semi' ? null : ($sameBasis ? ($previous['depreciation'] ?? null) : null);
        $row['impairment'] = $sameBasis ? ($previous['impairment'] ?? null) : null;
        if ($sameBasis && isset($previous['financial_review'])) $row['financial_review'] = $previous['financial_review'];
        return $this->calculate($row, $form);
    }

    public function recordedFinancials(array $row, array $item, string $form): array
    {
        foreach (['depreciation', 'impairment'] as $field) $row[$field] = isset($item[$field]) ? round((float) $item[$field], 2) : null;
        return $this->calculate($row, $form);
    }

    public function apply(Request $request, array $snapshot, int $actor, string $action): array
    {
        $data = $request->validate([
            'review_header' => 'sometimes|array:accountable_officer,entity,designation',
            'review_header.accountable_officer' => 'required_with:review_header|string|max:255',
            'review_header.entity' => 'sometimes|nullable|string|max:255',
            'review_header.designation' => 'sometimes|nullable|string|max:255',
            'review_items' => 'sometimes|array|min:1|max:200',
            'review_items.*' => 'required|array:asset_id,depreciation,impairment',
            'review_items.*.asset_id' => 'required|integer|distinct',
            'review_items.*.depreciation' => 'sometimes|nullable|numeric|min:0',
            'review_items.*.impairment' => 'sometimes|nullable|numeric|min:0',
        ]);
        abort_if($action === 'review' && !$request->hasAny(['review_header', 'review_items']), 422, 'Enter the report header or accounting values to save a custodian review.');
        if (!$request->hasAny(['review_header', 'review_items'])) return $snapshot;
        if (isset($data['review_header'])) abort_if(trim($data['review_header']['accountable_officer'] ?? '') === '', 422, 'Confirm the accountable officer during custodian review.');
        foreach ($data['review_header'] ?? [] as $field => $value) {
            $snapshot['fields'][$field] = trim($value ?? '');
        }
        if (isset($data['review_items'])) {
            $expected = collect($snapshot['rows'])->pluck('asset_id')->map(fn ($id) => (int) $id)->sort()->values()->all();
            $actual = collect($data['review_items'])->pluck('asset_id')->map(fn ($id) => (int) $id)->sort()->values()->all();
            abort_unless($actual === $expected, 422, 'Custodian accounting review must retain every report item. Reload the report before reviewing it.');
            $items = collect($data['review_items'])->keyBy('asset_id');
            $assets = DB::table('asset')->whereIn('asset_id', $expected)->orderBy('asset_id')->lockForUpdate()->get()->keyBy('asset_id');
            foreach ($snapshot['rows'] as &$row) {
                $input = $items->get($row['asset_id']);
                if (isset($input['depreciation']) || isset($input['impairment'])) {
                    $asset = $assets->get($row['asset_id']);
                    abort_unless($asset && $this->sameCost($row['asset_value'] ?? null, $asset->asset_value)
                        && ($row['date_acquired'] ?? null) === $asset->date_acquired,
                        409, 'The asset acquisition cost or date changed. Return this report for correction before entering accounting values.');
                }
                foreach (['depreciation', 'impairment'] as $field) {
                    if (array_key_exists($field, $input)) $row[$field] = $input[$field] === null ? null : round((float) $input[$field], 2);
                }
                $row = $this->calculate($row, $snapshot['form_type']);
                if (array_key_exists('depreciation', $input) || array_key_exists('impairment', $input)) {
                    $row['financial_review'] = ['reviewed_by' => $actor, 'reviewed_at' => now()->toIso8601String(), 'action' => $action];
                }
            }
            unset($row);
        }
        $confirmed = !empty($snapshot['custodian_review']['accountable_officer_confirmed']) || isset($data['review_header']['accountable_officer']);
        $snapshot['custodian_review'] = ['reviewed_by' => $actor, 'reviewed_at' => now()->toIso8601String(), 'action' => $action,
            'accountable_officer_confirmed' => $confirmed];
        if (isset($snapshot['batch'])) {
            foreach (['accountable_officer', 'station', 'fund_cluster'] as $field) $snapshot['batch'][$field] = trim($snapshot['fields'][$field] ?? '');
        }
        return $snapshot;
    }

    private function calculate(array $row, string $form): array
    {
        if ($form === 'semi') $row['depreciation'] = null;
        $depreciation = $row['depreciation'] ?? null;
        $impairment = $row['impairment'] ?? null;
        foreach ([$depreciation, $impairment] as $amount) abort_if($amount !== null && (!is_numeric($amount) || !is_finite((float) $amount) || (float) $amount < 0), 422, 'Enter a valid non-negative accounting amount.');
        $cost = $row['asset_value'] ?? null;
        $deductions = round(round((float) ($depreciation ?? 0), 2) + round((float) ($impairment ?? 0), 2), 2);
        abort_if($cost !== null && $deductions > round((float) $cost, 2), 422, 'Financial deductions exceed cost.');
        $row['carrying_amount'] = $cost !== null && $impairment !== null && ($form === 'semi' || $depreciation !== null)
            ? round((float) $cost - $deductions, 2) : null;
        return $row;
    }

    private function sameCost($left, $right): bool
    {
        return $left === null || $right === null ? $left === $right : round((float) $left, 2) === round((float) $right, 2);
    }
}
