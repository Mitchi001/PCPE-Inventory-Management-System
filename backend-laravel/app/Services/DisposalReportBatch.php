<?php

namespace App\Services;

use Illuminate\Http\Request;

class DisposalReportBatch
{
    public function capture(Request $request, array $rows, array $fields, string $form, bool $confirm, int $actor): array
    {
        $data = $request->validate([
            'batch' => 'required|array:name,confirmed',
            'batch.name' => ($confirm ? 'required' : 'nullable').'|string|max:160',
            'batch.confirmed' => $confirm ? 'required|accepted' : 'sometimes|boolean',
        ]);
        $name = trim($data['batch']['name'] ?? '');
        abort_if($confirm && $name === '', 422, 'Enter a name for this disposal batch.');
        $this->validateRows($rows, $fields, $form, $confirm);
        if ($confirm) {
            foreach (['accountable_officer', 'station', 'fund_cluster'] as $key) {
                abort_if(trim($fields[$key] ?? '') === '', 422, 'Complete the accountable officer, station, and fund for this batch.');
            }
        }
        return ['name' => $name, 'accountable_officer' => trim($fields['accountable_officer'] ?? ''),
            'station' => trim($fields['station'] ?? ''), 'fund_cluster' => trim($fields['fund_cluster'] ?? ''),
            'confirmed_by' => $confirm ? $actor : null, 'confirmed_at' => $confirm ? now()->toIso8601String() : null];
    }

    public function validateRows(array $rows, array $fields, string $form, bool $requireFund = true): void
    {
        $normalize = fn ($value) => strtoupper(trim($value ?? ''));
        $legacyInspectors = collect($rows)->where('source_context', 'legacy_inspection')->pluck('existing_inspector_id')->unique();
        abort_if($legacyInspectors->count() > 1, 422, 'Completed assessments by different inspectors require separate reports.');
        $funds = collect($rows)->map(fn ($row) => $normalize($row['fund_source'] ?? null));
        abort_if($funds->filter()->unique()->count() > 1, 422, 'A disposal batch can contain only one fund. Create a separate report for each fund.');
        abort_if($requireFund && $funds->contains(''), 422, 'An asset has no fund source. Complete its asset record before submitting this batch.');
        $fund = $funds->filter()->first();
        abort_if($fund && $normalize($fields['fund_cluster'] ?? '') !== $fund, 422, 'The report fund must match the selected assets.');
        foreach ($rows as $row) abort_unless(($row['form_type'] ?? $form) === $form, 422, 'PPE and semi-expendable property require separate batch reports.');
    }
}
