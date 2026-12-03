<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/** Required reference presence only; never provisions, renames or repairs data. */
class HistoricalReferencePrerequisites
{
    public function assertConditions(): void
    {
        $this->assertPresent('condition_rate', 'condition_rate_id', [1, 2, 3, 4, 5]);
    }

    public function assertInspector(): void
    {
        $this->assertPresent('user_type', 'role', ['Inspector']);
    }

    public function assertDisposalModes(): void
    {
        $this->assertPresent('disposal_type', 'mode_of_disposal', ['Auction', 'Destruction', 'Donation', 'Transfer', 'Other']);
    }

    private function assertPresent(string $table, string $column, array $required): void
    {
        $present = DB::table($table)->whereIn($column, $required)->pluck($column)->all();
        abort_unless(count(array_diff($required, $present)) === 0, 503,
            'Reference-data prerequisite missing: '.$table.'. Ask the administrator to review controlled reference provisioning; no automatic provisioning or historical repair was attempted.');
    }
}
