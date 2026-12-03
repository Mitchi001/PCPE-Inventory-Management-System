<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;

class InventoryCoverage
{
    public function summary(object $session): array
    {
        $assets = app(PhysicalVerification::class)->assets($session);
        $target = (clone $assets)->count();
        $remaining = (clone $assets)->whereNotExists(function ($query) use ($session) {
            $query->selectRaw('1')->from('inventory_count as ic')
                ->whereColumn('ic.asset_id', 'a.asset_id')
                ->where('ic.inventory_count_session_id', $session->inventory_count_session_id);
        })->count();
        return ['target' => $target, 'scanned' => $target - $remaining, 'remaining' => $remaining];
    }

    public function assertComplete(object $session): void
    {
        $remaining = app(PhysicalVerification::class)->unresolved($session);
        abort_if($remaining > 0, 422, 'Cannot complete inventory: '.$remaining.' assets await physical verification. Record the committee\'s Found or Not Found result for every asset before completing this count.');
    }
}
