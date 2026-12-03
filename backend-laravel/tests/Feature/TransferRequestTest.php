<?php
namespace Tests\Feature;

use App\Services\IssuanceForm;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TransferRequestTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        // Miniature SQLite fixtures cover business behavior; the actual deployment
        // prerequisite is covered on isolated MariaDB, including a missing-object test.
        $this->instance(\App\Services\MaintenanceDisposalSchemaPrerequisites::class,
            new class extends \App\Services\MaintenanceDisposalSchemaPrerequisites {
                public function assertMaintenance(): void {}
            });
        // Provision the fixture explicitly; requests no longer install tables.
        DB::statement('CREATE TABLE asset_maintenance_log (maintenance_log_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER NOT NULL, maintenance_date TEXT, downtime_started_at TEXT, resolved_at TEXT, maintenance_type TEXT, maintenance_status TEXT DEFAULT \'reported\', fault_type TEXT, technician_user_id INTEGER, technician_name TEXT, technician_contact TEXT, repair_cost REAL, downtime_hours REAL, remarks TEXT, requested_by_user_id INTEGER, work_done TEXT, follow_up_maintenance_date TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)');
        foreach ([
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, reference_type TEXT, accountability_reference_number TEXT, issued_to_user_id INTEGER, issued_by_user_id INTEGER, date_issued TEXT, remarks TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, accountability_document_id INTEGER, asset_id INTEGER, status_id INTEGER, date_issued TEXT, remarks TEXT, transaction_type_id INTEGER, issued_condition_rate_id INTEGER, date_returned TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, article_id INTEGER, description TEXT, property_number TEXT, asset_value DECIMAL, date_acquired TEXT, unit_of_measure_id INTEGER DEFAULT 1, fund_source TEXT, condition_rate_id INTEGER, status_id INTEGER)',
            'CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, position TEXT)',
        ] as $sql) DB::statement($sql);
        DB::statement('CREATE TABLE unit_of_measure (unit_of_measure_id INTEGER PRIMARY KEY, unit_name TEXT UNIQUE)');
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 1, 'unit_name' => 'unit']);
        (require database_path('migrations-history/pre-baseline/2026_09_06_000000_create_issuance_form_snapshots.php'))->up();
        DB::statement('CREATE TABLE asset_transfer_logs (asset_transfer_logs_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, transfer_from INTEGER, transfer_to INTEGER, remarks TEXT, transfer_date TEXT)');
        (require database_path('migrations/2026_10_15_000001_add_timestamps_to_asset_transfer_logs.php'))->up();
        DB::table('user')->insert([
            ['user_id' => 1, 'first_name' => 'Property', 'last_name' => 'Custodian', 'position' => 'Custodian'],
            ['user_id' => 2, 'first_name' => 'Original', 'last_name' => 'Recipient', 'position' => 'Teacher'],
        ]);
        DB::table('article')->insert(['article_id' => 1, 'article_name' => 'Laptop']);
        DB::table('asset')->insert(['asset_id' => 1, 'article_id' => 1, 'description' => '<script>test</script>', 'property_number' => 'P-001', 'asset_value' => 60000, 'date_acquired' => '2026-01-01', 'unit_of_measure_id' => 1, 'fund_source' => 'GF']);
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'reference_type' => 'PAR', 'accountability_reference_number' => 'PAR-001', 'issued_to_user_id' => 2, 'issued_by_user_id' => 1, 'date_issued' => '2026-09-06']);
        DB::table('issuance')->insert(['issuance_id' => 1, 'accountability_document_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
        DB::transaction(fn () => app(IssuanceForm::class)->captureNewDocument(1));
        DB::statement('ALTER TABLE user ADD COLUMN user_type_id INTEGER DEFAULT 3');
        DB::statement('ALTER TABLE user ADD COLUMN status_id INTEGER DEFAULT 16');
        DB::statement('CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)');
        DB::table('user_type')->insert([['user_type_id' => 2, 'role' => 'Property Custodian'], ['user_type_id' => 3, 'role' => 'End User']]);
        DB::table('user')->where('user_id', 1)->update(['user_type_id' => 2]);
        DB::table('user')->insert(['user_id' => 3, 'first_name' => 'Next', 'last_name' => 'Recipient', 'user_type_id' => 3, 'status_id' => 16]);
        DB::table('asset')->update(['status_id' => 2, 'condition_rate_id' => 2]);
        DB::statement('CREATE TABLE audit_trail (action TEXT, user_id INTEGER, timestamp TEXT, details TEXT)');
        DB::statement('CREATE TABLE notification (user_id INTEGER, title TEXT, message TEXT, is_read INTEGER, created_at TEXT, updated_at TEXT)');
        (require database_path('migrations-history/pre-baseline/2026_09_17_000001_create_asset_transfer_requests.php'))->up();
    }


    private function actor(int $id = 2): static
    {
        return $this->withSession(['user_id' => $id, 'user_type_id' => $id === 1 ? 2 : 3, 'user_type' => $id === 1 ? 'Property Custodian' : 'End User']);
    }

    private function submit(array $overrides = [])
    {
        return $this->actor()->postJson('/api/transfer-requests', array_replace(['action' => 'create', 'asset_id' => 1, 'proposed_recipient_id' => 3, 'reason' => 'Reassignment to another office'], $overrides));
    }

    private function approve(): void
    {
        $this->actor(1)->postJson('/api/transfer-requests', ['action' => 'approve', 'transfer_request_id' => 1])->assertOk();
    }

    private function complete(array $overrides = [])
    {
        return $this->actor(1)->postJson('/api/issuance', array_replace(['action' => 'transfer', 'asset_id' => 1, 'new_user_id' => 3, 'transfer_request_id' => 1, 'accountability_reference_number_transfer' => 'PAR-TRANSFER', 'handover_confirmed' => true, 'remarks' => 'Reassignment to another office'], $overrides));
    }

    public function test_request_approval_and_completion_update_accountability_only_at_completion(): void
    {
        $this->travelTo(now()->startOfSecond());
        $this->submit(['status' => 'completed', 'requested_by' => 3])->assertCreated();
        $this->assertDatabaseHas('asset_transfer_request', ['status' => 'pending', 'requested_by' => 2]);
        $this->approve();
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseCount('asset_transfer_logs', 0);
        $this->complete()->assertOk();
        $this->assertDatabaseHas('asset_transfer_logs', [
            'asset_id' => 1,
            'transfer_date' => now()->toDateTimeString(),
            'created_at' => now()->toDateTimeString(),
            'updated_at' => now()->toDateTimeString(),
        ]);
        $this->assertDatabaseHas('asset_transfer_request', ['status' => 'completed', 'open_asset_id' => null, 'completed_transfer_id' => 1, 'completed_document_id' => 2]);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 3]);
        $this->assertDatabaseHas('accountability_document', ['accountability_document_id' => 2, 'issued_to_user_id' => 3]);
        $this->assertDatabaseCount('audit_trail', 3);
        $this->assertDatabaseHas('notification', ['user_id' => 3, 'title' => 'Transfer request Completed']);
        $this->complete()->assertConflict();
        $this->assertDatabaseCount('asset_transfer_logs', 1);
    }

    public function test_requests_are_private_and_decisions_require_custodian(): void
    {
        $this->getJson('/api/transfer-requests')->assertUnauthorized();
        $this->submit()->assertCreated();
        $this->actor(3)->getJson('/api/transfer-requests')->assertJsonCount(0, 'transfer_requests');
        $this->actor()->getJson('/api/transfer-requests')->assertJsonCount(1, 'transfer_requests');
        $this->actor()->postJson('/api/transfer-requests', ['action' => 'approve', 'transfer_request_id' => 1])->assertForbidden();
        $this->actor(3)->postJson('/api/transfer-requests', ['action' => 'cancel', 'transfer_request_id' => 1])->assertForbidden();
    }

    public function test_duplicates_invalid_recipients_and_unowned_assets_are_rejected(): void
    {
        $this->submit(['proposed_recipient_id' => 2])->assertUnprocessable();
        $this->submit(['proposed_recipient_id' => 1])->assertUnprocessable();
        $this->submit(['reason' => '   '])->assertUnprocessable();
        DB::table('user')->where('user_id', 3)->update(['status_id' => 17]);
        $this->submit()->assertUnprocessable();
        DB::table('user')->where('user_id', 3)->update(['status_id' => 16]);
        DB::table('accountability_document')->update(['issued_to_user_id' => 3]);
        $this->submit()->assertForbidden();
        DB::table('accountability_document')->update(['issued_to_user_id' => 2]);
        $this->submit()->assertCreated();
        $this->submit()->assertConflict();
        $this->assertDatabaseCount('asset_transfer_request', 1);
    }

    public function test_cancellation_and_rejection_release_the_asset(): void
    {
        $this->submit()->assertCreated();
        $this->actor()->postJson('/api/transfer-requests', ['action' => 'cancel', 'transfer_request_id' => 1])->assertOk();
        $this->submit()->assertCreated();
        $this->actor(1)->postJson('/api/transfer-requests', ['action' => 'reject', 'transfer_request_id' => 2])->assertUnprocessable();
        $this->actor(1)->postJson('/api/transfer-requests', ['action' => 'reject', 'transfer_request_id' => 2, 'review_remarks' => 'Recipient does not need this asset.'])->assertOk();
        $this->assertDatabaseHas('asset_transfer_request', ['transfer_request_id' => 2, 'status' => 'rejected', 'open_asset_id' => null]);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
    }

    public function test_completion_rechecks_approval_handover_recipient_and_issuance(): void
    {
        $this->submit()->assertCreated();
        $this->complete()->assertConflict();
        $this->approve();
        $this->actor()->postJson('/api/transfer-requests', ['action' => 'cancel', 'transfer_request_id' => 1])->assertConflict();
        $this->complete(['handover_confirmed' => false])->assertUnprocessable();
        $this->complete(['new_user_id' => 1])->assertConflict();
        DB::table('user')->where('user_id', 3)->update(['status_id' => 17]);
        $this->complete()->assertUnprocessable();
        DB::table('user')->where('user_id', 3)->update(['status_id' => 16]);
        DB::table('accountability_document')->update(['issued_to_user_id' => 1]);
        $this->complete()->assertConflict();
        $this->assertDatabaseCount('asset_transfer_logs', 0);
    }

    public function test_open_return_and_disposal_block_transfer_requests(): void
    {
        DB::statement('CREATE TABLE asset_return (asset_id INTEGER, status TEXT)');
        DB::table('asset_return')->insert(['asset_id' => 1, 'status' => 'for_approval']);
        $this->submit()->assertConflict();
        DB::table('asset_return')->delete();
        DB::statement('CREATE TABLE disposal_case (asset_id INTEGER, status TEXT)');
        DB::table('disposal_case')->insert(['asset_id' => 1, 'status' => 'candidate']);
        $this->submit()->assertConflict();
    }

    public function test_direct_transfer_cannot_bypass_open_request_but_remains_available_without_one(): void
    {
        $this->submit()->assertCreated();
        $this->complete(['transfer_request_id' => null])->assertConflict()->assertJsonPath('transfer_request_id', 1);
        $this->actor()->postJson('/api/transfer-requests', ['action' => 'cancel', 'transfer_request_id' => 1])->assertOk();
        $this->complete(['transfer_request_id' => null])->assertOk();
    }

    public function test_direct_transfer_requires_handover_and_a_reason_without_changing_records(): void
    {
        foreach ([['handover_confirmed' => false], ['handover_confirmed' => null], ['remarks' => '   '], ['remarks' => str_repeat('a', 4001)]] as $invalid) {
            $this->complete(['transfer_request_id' => null, ...$invalid])->assertUnprocessable();
        }
        $this->assertDatabaseCount('accountability_document', 1);
        $this->assertDatabaseCount('asset_transfer_logs', 0);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
    }

    public function test_direct_transfer_rejects_current_inactive_and_non_end_user_recipients(): void
    {
        $this->complete(['transfer_request_id' => null, 'new_user_id' => 2])->assertUnprocessable();
        $this->complete(['transfer_request_id' => null, 'new_user_id' => 1])->assertUnprocessable();
        DB::table('user')->where('user_id', 3)->update(['status_id' => 17]);
        $this->complete(['transfer_request_id' => null])->assertUnprocessable();
        $this->assertDatabaseCount('asset_transfer_logs', 0);
    }

    public function test_duplicate_transfer_reference_returns_an_actionable_error_and_rolls_back(): void
    {
        $this->complete(['transfer_request_id' => null, 'accountability_reference_number_transfer' => 'PAR-001'])
            ->assertUnprocessable()->assertJsonPath('message', 'Accountability reference number already exists for another person');
        DB::table('accountability_document')->insert(['accountability_document_id' => 2, 'reference_type' => 'PAR', 'accountability_reference_number' => 'PAR-EXISTING', 'issued_to_user_id' => 3]);
        $this->complete(['transfer_request_id' => null, 'accountability_reference_number_transfer' => 'PAR-EXISTING'])
            ->assertUnprocessable()->assertJsonPath('message', 'This reference already exists. Use a new reference for this issuance.');
        $this->assertDatabaseCount('asset_transfer_logs', 0);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
    }

    public function test_direct_transfer_rechecks_the_reviewed_issuance_and_document_type(): void
    {
        $this->complete(['transfer_request_id' => null, 'current_issuance_id' => 99])->assertConflict();
        $this->complete(['transfer_request_id' => null, 'reference_type' => 'ICS'])->assertConflict();
        $this->assertDatabaseCount('asset_transfer_logs', 0);
        $this->complete(['transfer_request_id' => null, 'current_issuance_id' => 1, 'reference_type' => 'PAR'])->assertOk();
        $this->assertDatabaseHas('accountability_document', ['accountability_document_id' => 2, 'reference_type' => 'PAR']);
    }

    public function test_direct_transfer_cannot_bypass_disposal_or_pending_return_reviews(): void
    {
        DB::statement('CREATE TABLE disposal_case (asset_id INTEGER, status TEXT)');
        DB::table('disposal_case')->insert(['asset_id' => 1, 'status' => 'candidate']);
        $this->complete(['transfer_request_id' => null])->assertConflict()->assertJsonPath('message', 'Resolve the disposal review first.');
        DB::table('disposal_case')->delete();
        DB::table('asset_maintenance_log')->insert(['asset_id' => 1, 'maintenance_type' => 'Return Request', 'maintenance_status' => 'requested']);
        $this->complete(['transfer_request_id' => null])->assertConflict()->assertJsonPath('message', 'Resolve the pending return or disposal request first.');
        $this->assertDatabaseCount('asset_transfer_logs', 0);
    }

    public function test_transfer_preserves_the_active_ics_type_even_when_current_asset_value_is_above_threshold(): void
    {
        DB::table('asset')->insert(['asset_id' => 2, 'article_id' => 1, 'property_number' => 'ICS-LEGACY', 'asset_value' => 60000, 'condition_rate_id' => 2, 'status_id' => 2, 'fund_source' => 'GF']);
        DB::table('accountability_document')->insert(['accountability_document_id' => 2, 'reference_type' => 'ICS', 'accountability_reference_number' => 'ICS-ORIGINAL', 'issued_to_user_id' => 2, 'issued_by_user_id' => 1]);
        DB::table('issuance')->insert(['issuance_id' => 2, 'accountability_document_id' => 2, 'asset_id' => 2, 'status_id' => 2]);
        DB::transaction(fn () => app(IssuanceForm::class)->captureNewDocument(2));
        $response = $this->complete(['transfer_request_id' => null, 'asset_id' => 2, 'current_issuance_id' => 2, 'reference_type' => 'ICS', 'accountability_reference_number_transfer' => 'ICS-TRANSFER']);
        $response->assertOk();
        $this->assertSame('ICS', app(IssuanceForm::class)->readForView($response->json('document_ids.0'))['reference_type']);
        $this->assertDatabaseHas('accountability_document', ['accountability_document_id' => 2, 'accountability_reference_number' => 'ICS-ORIGINAL', 'issued_to_user_id' => 2]);
    }

    public function test_issuance_list_supplies_transfer_context_and_active_recipients_with_offices(): void
    {
        DB::statement('ALTER TABLE asset ADD COLUMN office_id INTEGER');
        DB::statement('ALTER TABLE asset ADD COLUMN classification_id INTEGER');
        DB::statement('ALTER TABLE asset ADD COLUMN asset_image TEXT');
        DB::statement('ALTER TABLE user ADD COLUMN office_id INTEGER');
        DB::statement('CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT)');
        DB::statement('CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT)');
        DB::statement('CREATE TABLE classification (classification_id INTEGER PRIMARY KEY, classification_name TEXT, classification_code TEXT, standard_useful_life_years INTEGER)');
        DB::table('office')->insert(['office_id' => 1, 'office_name' => 'Accounting Office']);
        DB::table('asset')->update(['office_id' => 1, 'asset_image' => 'printer photo.jpg']);
        DB::table('user')->where('user_id', 3)->update(['office_id' => 1]);
        DB::table('user')->insert(['user_id' => 4, 'first_name' => 'Inactive', 'last_name' => 'Recipient', 'user_type_id' => 3, 'status_id' => 17]);
        $this->submit()->assertCreated();
        $this->actor(1)->getJson('/api/issuance')->assertOk()
            ->assertJsonPath('issued.0.issuance_id', 1)
            ->assertJsonPath('issued.0.accountability_reference_number', 'PAR-001')
            ->assertJsonPath('issued.0.office_name', 'Accounting Office')
            ->assertJsonPath('issued.0.asset_image_url', 'http://localhost/PCPE-Inventory-Management-System/uploads/asset_images/printer%20photo.jpg')
            ->assertJsonPath('issued.0.open_transfer_request_id', 1)
            ->assertJsonPath('issued.0.open_transfer_status', 'pending')
            ->assertJsonCount(2, 'users')
            ->assertJsonPath('users.0.office_name', 'Accounting Office');
        $this->assertDatabaseCount('accountability_document', 1);
        $this->assertDatabaseCount('asset_transfer_logs', 0);
    }

    public function test_failure_rolls_back_accountability_request_and_transfer_history(): void
    {
        $this->submit()->assertCreated();
        $this->approve();
        DB::statement('DROP TABLE audit_trail');
        $this->complete()->assertStatus(500);
        $this->assertDatabaseHas('asset_transfer_request', ['status' => 'approved', 'completed_transfer_id' => null]);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseCount('asset_transfer_logs', 0);
        $this->assertDatabaseCount('accountability_document', 1);
    }

    public function test_transfer_photo_reads_current_asset_data_with_custodian_permissions(): void
    {
        DB::statement('ALTER TABLE asset ADD COLUMN asset_image TEXT');
        $this->actor(1)->getJson('/api/issuance?mode=asset_photo&asset_id=1')->assertOk()->assertJsonPath('asset_image_url', null);
        DB::table('asset')->where('asset_id', 1)->update(['asset_image' => 'laptop photo.jpg']);
        $this->actor(1)->getJson('/api/issuance?mode=asset_photo&asset_id=1')->assertOk()
            ->assertJsonPath('asset_id', 1)
            ->assertJsonPath('asset_image', 'laptop photo.jpg')
            ->assertJsonPath('asset_image_url', 'http://localhost/PCPE-Inventory-Management-System/uploads/asset_images/laptop%20photo.jpg');
        $this->actor(2)->getJson('/api/issuance?mode=asset_photo&asset_id=1')->assertForbidden();
        $this->actor(1)->getJson('/api/issuance?mode=asset_photo&asset_id=999')->assertNotFound();
        $this->actor(1)->getJson('/api/issuance?mode=asset_photo')->assertUnprocessable();
        $this->assertDatabaseCount('asset_transfer_logs', 0);
        $this->assertDatabaseCount('accountability_document', 1);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
    }
    public function test_old_maintenance_endpoint_rejects_transfer_requests(): void
    {
        $this->actor()->postJson('/api/alerts', ['action' => 'add_maintenance_log', 'asset_id' => 1, 'maintenance_type' => 'Transfer Request', 'fault_type' => 'Move asset'])->assertUnprocessable();
        $this->assertDatabaseCount('asset_maintenance_log', 0);
    }

    public function test_pending_transfer_blocks_new_return_request_and_new_return_blocks_transfer(): void
    {
        $this->submit()->assertCreated();
        $this->actor()->postJson('/api/alerts', ['action' => 'add_maintenance_log', 'asset_id' => 1, 'maintenance_type' => 'Return Request', 'fault_type' => 'No longer needed'])->assertConflict();
        $this->assertDatabaseCount('asset_maintenance_log', 0);
        $this->actor()->postJson('/api/transfer-requests', ['action' => 'cancel', 'transfer_request_id' => 1])->assertOk();
        $this->actor()->postJson('/api/alerts', ['action' => 'add_maintenance_log', 'asset_id' => 1, 'maintenance_type' => 'Return Request', 'fault_type' => 'No longer needed'])->assertOk();
        $this->submit()->assertConflict();
    }

}
