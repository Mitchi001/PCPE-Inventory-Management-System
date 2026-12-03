<?php

namespace Tests\Feature;

use App\Services\LifecycleNarrativeContext;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class LifecycleNarrativeContextTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
    }

    public function test_missing_optional_storage_is_explicitly_empty(): void
    {
        $context = app(LifecycleNarrativeContext::class)->forAssets([1])[1];
        $this->assertNull($context['latest_review']);
        $this->assertNull($context['latest_completed_inspection']);
        $this->assertNull($context['latest_assignment']);
    }

    public function test_latest_review_and_completed_evidence_are_asset_scoped_and_status_is_live(): void
    {
        DB::statement('CREATE TABLE asset_lifecycle_review (review_id INTEGER PRIMARY KEY, asset_id INTEGER, outcome TEXT, findings TEXT, remarks TEXT, next_review_date TEXT, inspection_assignment_id INTEGER, created_at TEXT)');
        DB::statement('CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, status TEXT, assigned_date TEXT)');
        DB::statement('CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY, asset_id INTEGER, inspection_assignment_id INTEGER, inspection_date TEXT, findings TEXT, remarks TEXT)');
        DB::table('asset_lifecycle_review')->insert([
            ['review_id' => 1, 'asset_id' => 1, 'outcome' => 'refer_inspection', 'next_review_date' => '2026-09-30', 'inspection_assignment_id' => 12],
            ['review_id' => 2, 'asset_id' => 1, 'outcome' => 'continue_monitoring', 'next_review_date' => '2026-10-30', 'inspection_assignment_id' => 12],
            ['review_id' => 3, 'asset_id' => 2, 'outcome' => 'refer_inspection', 'next_review_date' => '2026-10-31', 'inspection_assignment_id' => 14],
        ]);
        DB::table('inspection_assignment')->insert([
            ['inspection_assignment_id' => 12, 'asset_id' => 1, 'status' => 'Completed'],
            ['inspection_assignment_id' => 13, 'asset_id' => 1, 'status' => 'In Progress'],
            ['inspection_assignment_id' => 14, 'asset_id' => 2, 'status' => 'Completed'],
        ]);
        DB::table('inspection_record')->insert([
            ['inspection_id' => 1, 'asset_id' => 1, 'inspection_assignment_id' => 12, 'inspection_date' => '2026-09-27', 'findings' => 'Operates normally'],
            ['inspection_id' => 2, 'asset_id' => 1, 'inspection_assignment_id' => 13, 'inspection_date' => '2026-09-28', 'findings' => 'Draft finding'],
            ['inspection_id' => 3, 'asset_id' => 2, 'inspection_assignment_id' => 14, 'inspection_date' => '2026-09-29', 'findings' => 'Different asset'],
        ]);
        $service = app(LifecycleNarrativeContext::class);
        $context = $service->forAssets([1, 2])[1];
        $this->assertSame(2, $context['latest_review']['review_id']);
        $this->assertSame('2026-10-30', $context['latest_review']['next_review_date']);
        $this->assertSame('Completed', $context['linked_inspection']['status']);
        $this->assertSame('Operates normally', $context['latest_completed_inspection']['findings']);
        $this->assertCount(1, $context['linked_inspection_findings']);
        $this->assertSame('In Progress', $context['latest_assignment']['status']);
        DB::table('inspection_assignment')->where('inspection_assignment_id', 13)->update(['status' => 'Completed']);
        $updated = $service->forAssets([1])[1];
        $this->assertSame(2, $updated['latest_completed_inspection']['inspection_id']);
        $this->assertSame(12, $updated['linked_inspection']['inspection_assignment_id']);
        DB::table('inspection_assignment')->where('inspection_assignment_id', 13)->update(['status' => 'Cancelled']);
        $this->assertSame(1, $service->forAssets([1])[1]['latest_completed_inspection']['inspection_id']);
    }
}
