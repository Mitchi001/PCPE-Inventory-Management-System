<?php

namespace Tests\Feature;

use App\Services\InventoryFindingReview;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class InventoryFindingReviewTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, asset_id INTEGER, is_condition_match INTEGER, is_location_match INTEGER, is_duplicate INTEGER, discrepancy_status TEXT, condition_verification_status TEXT, discrepancy_remarks TEXT, condition_verification_remarks TEXT, discrepancy_verified_by_user_id INTEGER, condition_verified_by_user_id INTEGER, updated_at TEXT)');
        DB::table('inventory_count')->insert([
            'inventory_count_id' => 1, 'asset_id' => 10, 'is_condition_match' => 0,
            'is_location_match' => 1, 'is_duplicate' => 0,
            'discrepancy_status' => 'pending', 'condition_verification_status' => 'pending',
        ]);
    }

    public function test_condition_approval_records_both_decisions_together(): void
    {
        app(InventoryFindingReview::class)->review(1, 'condition', 'confirmed', 'Checked on site', 7);
        $record = DB::table('inventory_count')->first();
        $this->assertSame('confirmed', $record->discrepancy_status);
        $this->assertSame('confirmed', $record->condition_verification_status);
        $this->assertSame('Checked on site', $record->discrepancy_remarks);
        $this->assertSame('Checked on site', $record->condition_verification_remarks);
        $this->assertEquals(7, $record->condition_verified_by_user_id);
    }

    public function test_condition_decision_does_not_close_other_issues(): void
    {
        DB::table('inventory_count')->update(['is_location_match' => 0]);
        app(InventoryFindingReview::class)->review(1, 'condition', 'confirmed', 'Condition checked', 7);
        $this->assertSame('pending', DB::table('inventory_count')->value('discrepancy_status'));
        app(InventoryFindingReview::class)->review(1, 'discrepancy', 'rejected', 'Location report incorrect', 8);
        $this->assertSame('confirmed', DB::table('inventory_count')->value('condition_verification_status'));
        $this->assertSame('rejected', DB::table('inventory_count')->value('discrepancy_status'));
    }

    public function test_recheck_can_be_followed_by_one_final_decision(): void
    {
        app(InventoryFindingReview::class)->review(1, 'condition', 'recheck', 'Check again', 7);
        $this->assertSame('reinspection', DB::table('inventory_count')->value('condition_verification_status'));
        $this->assertSame('recheck', DB::table('inventory_count')->value('discrepancy_status'));
        app(InventoryFindingReview::class)->review(1, 'condition', 'rejected', 'Finding was incorrect', 8);
        try {
            app(InventoryFindingReview::class)->review(1, 'condition', 'confirmed', 'Repeated submission', 7);
            $this->fail('A completed decision must not be overwritten.');
        } catch (HttpException $error) {
            $this->assertSame(409, $error->getStatusCode());
        }
        $this->assertSame('rejected', DB::table('inventory_count')->value('condition_verification_status'));
    }

    public function test_old_verified_condition_discrepancy_does_not_require_another_decision(): void
    {
        DB::table('inventory_count')->update(['discrepancy_status' => 'confirmed']);
        try {
            app(InventoryFindingReview::class)->review(1, 'condition', 'confirmed', 'Already checked', 7);
            $this->fail('Legacy verification should be respected.');
        } catch (HttpException $error) {
            $this->assertSame(409, $error->getStatusCode());
        }
    }

    public function test_matching_conditions_cannot_be_approved_as_a_change(): void
    {
        DB::table('inventory_count')->update(['is_condition_match' => 1]);
        try {
            app(InventoryFindingReview::class)->review(1, 'condition', 'confirmed', 'No change', 7);
            $this->fail('Matching conditions should have no review action.');
        } catch (HttpException $error) {
            $this->assertSame(422, $error->getStatusCode());
        }
        $this->assertSame('pending', DB::table('inventory_count')->value('discrepancy_status'));
    }
}
