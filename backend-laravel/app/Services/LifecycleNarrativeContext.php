<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class LifecycleNarrativeContext
{
    // Load evidence in batches, including live assignment status rather than review-time status.
    public function forAssets(array $assetIds): array
    {
        if (!$assetIds) return [];
        $reviews = Schema::hasTable('asset_lifecycle_review')
            ? app(LifecycleReviews::class)->latest()->whereIn('r.asset_id', $assetIds)
                ->get(['r.asset_id', 'r.review_id', 'r.outcome', 'r.findings', 'r.remarks', 'r.next_review_date', 'r.inspection_assignment_id', 'r.created_at'])->keyBy('asset_id') : collect();
        $assignments = Schema::hasTable('inspection_assignment')
            ? DB::table('inspection_assignment')->whereIn('asset_id', $assetIds)->orderByDesc('inspection_assignment_id')
                ->get(['asset_id', 'inspection_assignment_id', 'status', 'assigned_date'])->keyBy('inspection_assignment_id') : collect();
        $records = Schema::hasTable('inspection_record')
            ? DB::table('inspection_record')->whereIn('asset_id', $assetIds)->orderByDesc('inspection_date')->orderByDesc('inspection_id')
                ->get(['asset_id', 'inspection_id', 'inspection_assignment_id', 'inspection_date', 'findings', 'remarks']) : collect();
        $result = [];
        foreach ($assetIds as $assetId) {
            $review = $reviews->get($assetId);
            $linked = $review ? $assignments->get($review->inspection_assignment_id) : null;
            if ($linked && (int) $linked->asset_id !== (int) $assetId) $linked = null;
            $completed = $records->filter(fn ($record) => (int) $record->asset_id === (int) $assetId
                && (int) ($assignments->get($record->inspection_assignment_id)->asset_id ?? 0) === (int) $assetId
                && ($assignments->get($record->inspection_assignment_id)->status ?? null) === 'Completed');
            $result[$assetId] = [
                'latest_review' => $review ? (array) $review : null,
                'linked_inspection' => $linked ? (array) $linked : null,
                'linked_inspection_findings' => $linked ? $completed->where('inspection_assignment_id', $linked->inspection_assignment_id)->values()->all() : [],
                'latest_completed_inspection' => $completed->first() ? (array) $completed->first() : null,
                'latest_assignment' => ($latest = $assignments->first(fn ($row) => (int) $row->asset_id === (int) $assetId)) ? (array) $latest : null,
            ];
        }
        return $result;
    }
}
