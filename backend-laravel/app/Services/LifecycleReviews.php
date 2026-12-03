<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class LifecycleReviews
{
    public function latest()
    {
        return DB::table('asset_lifecycle_review as r')->whereIn('r.review_id',
            DB::table('asset_lifecycle_review')->selectRaw('MAX(review_id)')->groupBy('asset_id'));
    }

    public function present(object $review): array
    {
        $result = (array) $review;
        $result['assessment'] = json_decode($review->assessment_json, true);
        unset($result['assessment_json'], $result['submission_key']);
        $result['inspection_status'] = isset($review->inspection_status) ? $review->inspection_status : null;
        $result['follow_up_status'] = $review->next_review_date < today()->toDateString() ? 'overdue'
            : ($review->next_review_date === today()->toDateString() ? 'due_today' : 'scheduled');
        return $result;
    }

    public function reminders(int $userId): array
    {
        if (!Schema::hasTable('asset_lifecycle_review')) return [];
        return $this->latest()->join('asset as a', 'a.asset_id', '=', 'r.asset_id')
            ->leftJoin('user as u', 'u.user_id', '=', 'r.reviewed_by')
            ->whereNotIn('a.status_id', [5, 6, 7])->where('r.next_review_date', '<=', today()->toDateString())
            ->where(function ($query) use ($userId) {
                $query->where('r.reviewed_by', $userId)->orWhereNull('u.user_id')
                    ->orWhere('u.status_id', '!=', 16)->orWhere('u.user_type_id', '!=', 2);
            })->orderBy('r.next_review_date')->get(['r.*', 'a.property_number'])
            ->map(fn ($row) => [
                'id' => 'lifecycle-review-due-'.$row->review_id,
                'asset_id' => $row->asset_id, 'title' => 'Lifecycle review due',
                'body' => ($row->property_number ?: 'Asset #'.$row->asset_id).': follow-up due '.$row->next_review_date.'. Review the latest findings and record the next action.',
                'date' => $row->next_review_date.' 00:00:00', 'tone' => 'warning',
                'target' => ['page' => 'alerts'],
            ])->all();
    }
}
