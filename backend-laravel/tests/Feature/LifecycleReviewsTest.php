<?php

namespace Tests\Feature;

use App\Services\LifecycleAssessment;
use App\Services\LifecycleReviews;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class LifecycleReviewsTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:', 'cache.default' => 'array']);
        DB::purge('sqlite');
        $this->travelTo(now()->setDate(2026, 9, 27)->startOfDay());
        foreach ([
            'asset' => 'asset_id INTEGER PRIMARY KEY, property_number TEXT, date_acquired TEXT, actual_useful_life INTEGER, classification_id INTEGER, condition_rate_id INTEGER, status_id INTEGER, location_id INTEGER',
            'user' => 'user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT',
            'user_type' => 'user_type_id INTEGER PRIMARY KEY, role TEXT',
            'audit_trail' => 'action TEXT, user_id INTEGER, timestamp TEXT, details TEXT',
            'notification' => 'user_id INTEGER, title TEXT, message TEXT, is_read INTEGER, created_at TEXT, updated_at TEXT',
            'inspection_assignment' => 'inspection_assignment_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, assigned_to_user_id INTEGER, assigned_by_user_id INTEGER, assigned_date TEXT, reason_for_inspection TEXT, priority TEXT, status TEXT, created_at TEXT, updated_at TEXT',
            'disposal_case' => 'disposal_case_id INTEGER PRIMARY KEY, asset_id INTEGER, status TEXT',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        DB::table('user_type')->insert([['user_type_id' => 1, 'role' => 'Admin'], ['user_type_id' => 2, 'role' => 'Property Custodian'], ['user_type_id' => 3, 'role' => 'End User'], ['user_type_id' => 5, 'role' => 'Inspector']]);
        foreach ([1 => 2, 2 => 3, 3 => 5, 4 => 1, 5 => 2] as $id => $role) DB::table('user')->insert(['user_id' => $id, 'user_type_id' => $role, 'status_id' => 16, 'first_name' => 'User', 'last_name' => (string) $id]);
        DB::table('asset')->insert(['asset_id' => 1, 'property_number' => 'TEST-1', 'date_acquired' => '2020-01-01', 'actual_useful_life' => 5, 'condition_rate_id' => 2, 'status_id' => 1]);
        (require database_path('migrations-history/pre-baseline/2026_09_27_000001_create_asset_lifecycle_reviews.php'))->up();
    }

    private function payload(array $overrides = []): array
    {
        return array_replace(['asset_id' => 1, 'submission_key' => (string) Str::uuid(), 'expected_latest_id' => 0,
            'outcome' => 'continue_monitoring', 'findings' => 'Verified condition and recent service records.',
            'remarks' => 'Continue monitoring pending the next assessment.', 'next_review_date' => '2026-10-01'], $overrides);
    }

    private function save(array $data)
    {
        return $this->withSession(['user_id' => 1, 'user_type_id' => 2])->postJson('/api/lifecycle-reviews', $data);
    }

    public function test_review_is_attributed_audited_and_does_not_change_asset_or_risk(): void
    {
        $asset = DB::table('asset')->first();
        $facts = app(LifecycleAssessment::class)->assess($asset);
        $result = $this->save($this->payload())->assertOk()->assertJsonPath('review.reviewed_by', 1)
            ->assertJsonPath('review.reviewer_name', 'User 1')->assertJsonPath('review.risk_level', 'replacement_due');
        $this->assertEquals($asset, DB::table('asset')->first());
        $this->assertSame($facts, app(LifecycleAssessment::class)->assess(DB::table('asset')->first()));
        $this->assertDatabaseHas('audit_trail', ['action' => 'Lifecycle review recorded', 'user_id' => 1]);
        $this->getJson('/api/lifecycle-reviews?asset_id=1')->assertOk()->assertJsonCount(1, 'history')->assertJsonPath('history.0.review_id', $result->json('review.review_id'));
    }

    public function test_authentication_permissions_and_disabled_features_are_enforced(): void
    {
        $this->getJson('/api/lifecycle-reviews')->assertUnauthorized();
        $this->postJson('/api/lifecycle-reviews', $this->payload())->assertUnauthorized();
        foreach ([2 => 3, 3 => 5, 4 => 1] as $id => $role) {
            $this->withSession(['user_id' => $id, 'user_type_id' => $role])->getJson('/api/lifecycle-reviews')->assertForbidden();
            $this->postJson('/api/lifecycle-reviews', $this->payload())->assertForbidden();
        }
        DB::statement('CREATE TABLE user_feature_permission (user_id INTEGER, page TEXT, enabled INTEGER)');
        DB::table('user_feature_permission')->insert(['user_id' => 1, 'page' => 'alerts', 'enabled' => 0]);
        $this->save($this->payload())->assertForbidden();
        $this->assertDatabaseCount('asset_lifecycle_review', 0);
    }

    public function test_validation_retired_assets_and_normal_assets_are_rejected(): void
    {
        foreach ([['remarks' => '  '], ['outcome' => 'approve_purchase'], ['next_review_date' => '2026-09-27'], ['next_review_date' => '2026-09-20'], ['next_review_date' => 'not-a-date']] as $invalid) $this->save($this->payload($invalid))->assertUnprocessable();
        DB::table('asset')->update(['status_id' => 7]);
        $this->save($this->payload())->assertConflict();
        DB::table('asset')->update(['status_id' => 1, 'date_acquired' => '2026-09-01']);
        $this->save($this->payload())->assertConflict();
        $this->assertDatabaseCount('asset_lifecycle_review', 0);
        $this->assertDatabaseCount('audit_trail', 0);
    }

    public function test_retries_are_idempotent_and_stale_reviews_cannot_overwrite_history(): void
    {
        $payload = $this->payload();
        $id = $this->save($payload)->assertOk()->json('review.review_id');
        $this->save($payload)->assertOk()->assertJsonPath('review.review_id', $id);
        $this->save($this->payload())->assertConflict();
        $this->save($this->payload(['expected_latest_id' => $id, 'remarks' => 'Follow-up confirmed.']))->assertOk();
        $this->assertDatabaseCount('asset_lifecycle_review', 2);
        $this->assertDatabaseCount('audit_trail', 2);
        $this->getJson('/api/lifecycle-reviews?asset_id=1')->assertJsonCount(2, 'history')->assertJsonPath('history.1.remarks', $payload['remarks']);
    }

    public function test_inspection_referrals_create_real_assignments_and_notify_inspectors(): void
    {
        $payload = $this->payload(['outcome' => 'refer_inspection', 'inspector_id' => 3]);
        $id = $this->save($payload)->assertOk()->json('review.inspection_assignment_id');
        $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => $id, 'asset_id' => 1, 'assigned_to_user_id' => 3, 'status' => 'Assigned']);
        $this->assertDatabaseHas('notification', ['user_id' => 3, 'title' => 'Lifecycle Inspection Assigned']);
        $this->save($payload)->assertOk();
        $this->assertDatabaseCount('inspection_assignment', 1);
        $latest = DB::table('asset_lifecycle_review')->max('review_id');
        $this->save($this->payload(['expected_latest_id' => $latest, 'outcome' => 'refer_inspection', 'inspector_id' => 3]))->assertConflict();
        $this->save($this->payload(['expected_latest_id' => $latest, 'outcome' => 'refer_inspection', 'inspection_assignment_id' => $id]))->assertOk();
        $this->assertDatabaseCount('inspection_assignment', 1);
        $this->assertDatabaseCount('notification', 1);
    }

    public function test_wrong_asset_links_and_unavailable_inspectors_are_rejected(): void
    {
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 10, 'asset_id' => 99, 'status' => 'Assigned']);
        DB::table('disposal_case')->insert(['disposal_case_id' => 10, 'asset_id' => 99, 'status' => 'inspector_reviewed']);
        $this->save($this->payload(['inspection_assignment_id' => 10]))->assertUnprocessable();
        $this->save($this->payload(['disposal_case_id' => 10]))->assertUnprocessable();
        $this->save($this->payload(['outcome' => 'refer_inspection', 'inspector_id' => 2]))->assertUnprocessable();
        DB::table('user')->where('user_id', 3)->update(['status_id' => 17]);
        $this->save($this->payload(['outcome' => 'refer_inspection', 'inspector_id' => 3]))->assertUnprocessable();
        $this->assertDatabaseCount('asset_lifecycle_review', 0);
    }

    public function test_only_latest_due_reviews_remind_responsible_custodian_and_retired_assets_stop_reminders(): void
    {
        $id = $this->save($this->payload())->assertOk()->json('review.review_id');
        $service = app(LifecycleReviews::class);
        $this->assertCount(0, $service->reminders(1));
        $this->travelTo(now()->setDate(2026, 10, 1));
        $this->assertCount(1, $service->reminders(1));
        $this->assertCount(0, $service->reminders(5));
        $this->getJson('/api/lifecycle-reviews')->assertJsonPath('reviews.0.follow_up_status', 'due_today');
        $this->travel(1)->days();
        $this->getJson('/api/lifecycle-reviews')->assertJsonPath('reviews.0.follow_up_status', 'overdue');
        // A normal asset can still receive its scheduled follow-up without resetting its risk.
        DB::table('asset')->update(['date_acquired' => '2026-09-01']);
        $this->save($this->payload(['expected_latest_id' => $id, 'next_review_date' => '2026-11-01']))->assertOk()->assertJsonPath('review.risk_level', 'normal');
        $this->assertCount(0, $service->reminders(1));
        $this->travelTo(now()->setDate(2026, 11, 2));
        DB::table('user')->where('user_id', 1)->update(['status_id' => 17]);
        $this->assertCount(1, $service->reminders(5));
        DB::table('asset')->update(['status_id' => 7]);
        $this->assertCount(0, $service->reminders(5));
    }

    public function test_warning_monitoring_and_replacement_recommendation_preserve_scope(): void
    {
        DB::statement('ALTER TABLE asset ADD COLUMN last_verified_date TEXT');
        DB::table('asset')->update(['date_acquired' => '2022-06-01', 'last_verified_date' => '2026-09-27']);
        $before = DB::table('asset')->first();
        $id = $this->save($this->payload())->assertOk()->assertJsonPath('review.risk_level', 'near_eol')
            ->assertJsonPath('review.outcome', 'continue_monitoring')->json('review.review_id');
        $this->assertEquals($before, DB::table('asset')->first());
        DB::table('asset')->update(['date_acquired' => '2020-01-01']);
        $before = DB::table('asset')->first();
        $this->save($this->payload(['expected_latest_id' => $id, 'outcome' => 'recommend_replacement']))->assertOk()
            ->assertJsonPath('review.risk_level', 'replacement_due')->assertJsonPath('review.outcome', 'recommend_replacement');
        $this->assertEquals($before, DB::table('asset')->first());
        $this->assertDatabaseCount('disposal_case', 0);
        $this->assertDatabaseCount('inspection_assignment', 0);
        $this->assertDatabaseCount('asset_lifecycle_review', 2);
    }

    public function test_referred_inspection_can_complete_and_findings_return_to_custodian_review(): void
    {
        // The existing inspection controller initializes MySQL tables in store().
        // Use its actual submission handler with SQLite fixtures, as InspectionReasonTest does.
        DB::statement('ALTER TABLE inspection_assignment ADD COLUMN inspection_scope TEXT');
        DB::statement('ALTER TABLE inspection_assignment ADD COLUMN completed_at TEXT');
        DB::statement('CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT)');
        DB::statement('CREATE TABLE location (location_id INTEGER PRIMARY KEY, location_name TEXT, room_name TEXT, building TEXT)');
        DB::table('location')->insert(['location_id' => 1, 'location_name' => 'Property office']);
        DB::statement('CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, inspector_user_id INTEGER, inspection_assignment_id INTEGER, inspection_date TEXT, observed_location TEXT, observed_condition_rate_id INTEGER, identity_verified INTEGER, location_verified INTEGER, condition_verified INTEGER, findings TEXT, remarks TEXT, inspection_status TEXT, created_at TEXT, updated_at TEXT, observed_location_id INTEGER)');
        DB::table('condition_rate')->insert(['condition_rate_id' => 2, 'condition_label' => 'Good']);
        $review = $this->save($this->payload(['outcome' => 'refer_inspection', 'inspector_id' => 3]))->assertOk()->json('review');
        $request = \Illuminate\Http\Request::create('/api/inspections', 'POST', [
            'inspection_assignment_id' => $review['inspection_assignment_id'], 'inspection_date' => '2026-09-27',
            'observed_location_id' => 1,
            'observed_condition_rate_id' => 2, 'identity_verified' => true, 'location_verified' => true, 'condition_verified' => true,
            'findings' => 'Verified asset identity, location and operating condition.', 'remarks' => 'Continue monitoring; service life has been exceeded.',
        ]);
        $session = new \Illuminate\Session\Store('inspection-integration', new \Illuminate\Session\ArraySessionHandler(120));
        $session->put(['user_id' => 3, 'user_type_id' => 5]);
        $request->setLaravelSession($session);
        $response = (new \ReflectionMethod(\App\Http\Controllers\Api\InspectionsController::class, 'submit'))
            ->invoke(app(\App\Http\Controllers\Api\InspectionsController::class), $request);
        $this->assertSame(200, $response->getStatusCode());
        $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => $review['inspection_assignment_id'], 'status' => 'Completed']);
        $this->getJson('/api/lifecycle-reviews?asset_id=1')->assertOk()
            ->assertJsonPath('inspections.0.status', 'Completed')
            ->assertJsonPath('inspection_records.0.findings', 'Verified asset identity, location and operating condition.')
            ->assertJsonPath('history.0.inspection_assignment_id', $review['inspection_assignment_id']);
        $this->assertDatabaseHas('notification', ['user_id' => 1, 'title' => 'Inspection Completed']);
        $this->save($this->payload(['expected_latest_id' => $review['review_id'], 'inspection_assignment_id' => $review['inspection_assignment_id'], 'remarks' => 'Custodian reviewed the completed inspection.']))->assertOk();
        $this->assertDatabaseCount('asset_lifecycle_review', 2);
        $this->assertSame('replacement_due', app(LifecycleAssessment::class)->assess(DB::table('asset')->first())['risk_level']);
    }

    public function test_due_review_is_delivered_by_notification_endpoint_and_clears_after_follow_up(): void
    {
        (require database_path('migrations-history/pre-baseline/2026_09_17_000003_create_lifecycle_notifications.php'))->up();
        $id = $this->save($this->payload())->assertOk()->json('review.review_id');
        $this->getJson('/api/lifecycle-notifications')->assertOk()->assertJsonCount(0, 'notifications');
        $this->travelTo(now()->setDate(2026, 10, 2));
        $this->getJson('/api/lifecycle-notifications')->assertOk()->assertJsonCount(1, 'notifications')
            ->assertJsonPath('notifications.0.id', 'lifecycle-review-due-'.$id)->assertJsonPath('notifications.0.target.page', 'alerts');
        $this->withSession(['user_id' => 5, 'user_type_id' => 2])->getJson('/api/lifecycle-notifications')->assertOk()->assertJsonCount(0, 'notifications');
        $this->save($this->payload(['expected_latest_id' => $id, 'next_review_date' => '2026-11-01']))->assertOk();
        $this->getJson('/api/lifecycle-notifications')->assertOk()->assertJsonCount(0, 'notifications');
    }

    public function test_decision_only_reviews_and_live_inspection_status_preserve_legacy_history(): void
    {
        $first = $this->save($this->payload(['outcome' => 'refer_inspection', 'inspector_id' => 3, 'findings' => null, 'remarks' => 'Assess continued use.']))->assertOk()
            ->assertJsonPath('review.findings', '')->assertJsonPath('review.inspection_status', 'Assigned')->json('review');
        $this->assertDatabaseHas('inspection_assignment', ['reason_for_inspection' => 'Lifecycle review: Assess continued use.']);
        $this->getJson('/api/lifecycle-reviews')->assertOk()->assertJsonPath('reviews.0.inspection_status', 'Assigned');
        DB::table('inspection_assignment')->update(['status' => 'Completed']);
        $this->getJson('/api/lifecycle-reviews')->assertOk()->assertJsonPath('reviews.0.inspection_status', 'Completed');
        $this->save($this->payload(['expected_latest_id' => $first['review_id'], 'findings' => '', 'remarks' => 'Continue monitoring based on inspection.', 'inspection_assignment_id' => $first['inspection_assignment_id']]))->assertOk();
        $this->getJson('/api/lifecycle-reviews?asset_id=1')->assertOk()->assertJsonCount(2, 'history')->assertJsonPath('history.1.remarks', 'Assess continued use.');
    }
}
