<?php

namespace Tests\Feature;

use App\Services\IssuanceForm;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class IssuanceFormTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, reference_type TEXT, accountability_reference_number TEXT, issued_to_user_id INTEGER, issued_by_user_id INTEGER, date_issued TEXT, remarks TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, accountability_document_id INTEGER, asset_id INTEGER, status_id INTEGER, date_issued TEXT, remarks TEXT, transaction_type_id INTEGER, issued_condition_rate_id INTEGER, date_returned TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, article_id INTEGER, description TEXT, property_number TEXT, asset_value DECIMAL, date_acquired TEXT, unit_of_measure_id INTEGER DEFAULT 1, fund_source TEXT, condition_rate_id INTEGER, status_id INTEGER)',
            'CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, position TEXT, user_type_id INTEGER DEFAULT 3, status_id INTEGER DEFAULT 16)',
        ] as $sql) DB::statement($sql);
        DB::statement('CREATE TABLE unit_of_measure (unit_of_measure_id INTEGER PRIMARY KEY, unit_name TEXT UNIQUE)');
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 1, 'unit_name' => 'unit']);
        (require database_path('migrations-history/pre-baseline/2026_09_06_000000_create_issuance_form_snapshots.php'))->up();
        DB::statement('CREATE TABLE asset_transfer_logs (asset_id INTEGER, transfer_from INTEGER, transfer_to INTEGER, remarks TEXT, transfer_date TEXT)');
        (require database_path('migrations/2026_10_15_000001_add_timestamps_to_asset_transfer_logs.php'))->up();
        DB::table('user')->insert([
            ['user_id' => 1, 'first_name' => 'Property', 'last_name' => 'Custodian', 'position' => 'Custodian'],
            ['user_id' => 2, 'first_name' => 'Original', 'last_name' => 'Recipient', 'position' => 'Teacher'],
        ]);
        DB::table('article')->insert(['article_id' => 1, 'article_name' => 'Laptop']);
        DB::table('asset')->insert(['asset_id' => 1, 'article_id' => 1, 'description' => '<script>test</script>', 'property_number' => 'P-001', 'asset_value' => 60000, 'date_acquired' => '2026-01-01', 'unit_of_measure_id' => 1, 'fund_source' => 'GF']);
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'reference_type' => 'PAR', 'accountability_reference_number' => 'PAR-001', 'issued_to_user_id' => 2, 'issued_by_user_id' => 1, 'date_issued' => '2026-09-06']);
        DB::table('issuance')->insert(['issuance_id' => 1, 'accountability_document_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
    }

    public function test_new_form_resolves_unit_by_id_and_saved_form_retains_its_original_label(): void
    {
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 2, 'unit_name' => 'set']);
        DB::table('asset')->update(['unit_of_measure_id' => 2]);
        $payload = DB::transaction(fn () => app(IssuanceForm::class)->captureNewDocument(1));
        $this->assertSame('set', $payload['items'][0]['unit']);
        $saved = DB::table('issuance_form_snapshots')->value('payload');
        DB::table('unit_of_measure')->where('unit_of_measure_id', 2)->update(['unit_name' => 'pair']);
        $this->assertSame('set', app(IssuanceForm::class)->readForView(1)['items'][0]['unit']);
        $this->assertSame($saved, DB::table('issuance_form_snapshots')->value('payload'));
    }

    public function test_transfer_preserves_original_issuance_and_uses_real_sender(): void
    {
        $this->travelTo(now()->startOfSecond());
        $this->saveFixtureSnapshot(1);
        DB::table('asset')->update(['status_id' => 2, 'condition_rate_id' => 2]);
        DB::table('issuance')->update(['date_issued' => '2025-01-01']);
        DB::table('user')->insert(['user_id' => 3, 'first_name' => 'Next', 'last_name' => 'Recipient']);
        $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->postJson('/api/issuance', ['action' => 'transfer', 'asset_id' => 1, 'new_user_id' => 3, 'current_user_id' => 999, 'accountability_reference_number_transfer' => 'PAR-TRANSFER', 'handover_confirmed' => true, 'remarks' => 'Reassignment'])->assertOk();
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 3, 'accountability_document_id' => 1, 'date_issued' => '2025-01-01']);
        $this->assertDatabaseHas('asset_transfer_logs', [
            'transfer_from' => 2,
            'transfer_to' => 3,
            'transfer_date' => now()->toDateTimeString(),
            'created_at' => now()->toDateTimeString(),
            'updated_at' => now()->toDateTimeString(),
        ]);
        $this->assertSame(1, DB::table('issuance')->where('status_id', 2)->count());
        $this->assertSame(2, DB::table('issuance')->count());
    }

    public function test_confirming_issuance_saves_form_in_same_transaction(): void
    {
        DB::table('asset')->where('asset_id', 1)->update(['status_id' => 1, 'condition_rate_id' => 1]);
        $response = $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->postJson('/api/issuance', ['action' => 'issue', 'asset_id' => 1, 'user_id' => 2, 'accountability_reference_number' => 'PAR-NEW', 'fund_cluster' => '01']);
        $response->assertOk()->assertJsonPath('reference_type', 'PAR');
        $id = $response->json('document_ids.0');
        $this->assertDatabaseHas('issuance_form_snapshots', ['accountability_document_id' => $id]);
        $this->assertSame('GF', app(IssuanceForm::class)->readForView($id)['items'][0]['fund_cluster']);
    }

    public function test_bulk_issuance_saves_separate_ics_and_par_forms(): void
    {
        DB::table('asset')->where('asset_id', 1)->update(['status_id' => 1, 'condition_rate_id' => 1]);
        DB::table('asset')->insert(['asset_id' => 2, 'article_id' => 1, 'property_number' => 'I-001', 'asset_value' => 5000, 'status_id' => 1, 'condition_rate_id' => 1]);
        $response = $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->postJson('/api/issuance', ['action' => 'issue_bulk', 'asset_ids' => [1, 2], 'user_id' => 2, 'accountability_reference_number_ics' => 'ICS-NEW', 'accountability_reference_number_par' => 'PAR-NEW']);
        $response->assertOk()->assertJsonPath('issued_total', 2);
        $ids = $response->json('document_ids');
        $this->assertCount(2, $ids);
        $this->assertSame('ICS', app(IssuanceForm::class)->readForView($ids[0])['reference_type']);
        $this->assertSame('PAR', app(IssuanceForm::class)->readForView($ids[1])['reference_type']);
    }

    public function test_reprints_preserve_asset_and_recipient_after_edits_and_return(): void
    {
        $original = $this->saveFixtureSnapshot(1);
        DB::table('asset')->update(['asset_value' => 1, 'description' => 'Changed', 'fund_source' => 'STF']);
        DB::table('user')->where('user_id', 2)->update(['first_name' => 'Changed']);
        DB::table('issuance')->update(['status_id' => 1]);
        $this->assertSame($original, app(IssuanceForm::class)->readForView(1));
        $this->assertSame('Original Recipient', $original['issued_to']['name']);
        $this->assertFalse($original['legacy']);
    }

    public function test_bulk_form_contains_all_linked_assets(): void
    {
        DB::table('asset')->insert(['asset_id' => 2, 'article_id' => 1, 'property_number' => 'P-002', 'asset_value' => 75000]);
        DB::table('issuance')->insert(['issuance_id' => 2, 'accountability_document_id' => 1, 'asset_id' => 2, 'status_id' => 2]);
        $form = $this->saveFixtureSnapshot(1);
        $this->assertCount(2, $form['items']);
        $this->assertEquals(135000, array_sum(array_column($form['items'], 'amount')));
    }

    public function test_legacy_form_is_identified_and_survives_transfer(): void
    {
        $form = $this->saveFixtureSnapshot(1, true);
        DB::table('issuance')->update(['accountability_document_id' => 2]);
        $this->assertTrue($form['legacy']);
        $this->assertSame($form, app(IssuanceForm::class)->readForView(1));
    }

    public function test_form_endpoint_rejects_unauthenticated_and_end_user_access(): void
    {
        $this->getJson('/api/issuance?mode=form&document_id=1')->assertStatus(401);
        $this->withSession(['user_id' => 2, 'user_type' => 'End User', 'user_type_id' => 3])
            ->getJson('/api/issuance?mode=form&document_id=1')->assertStatus(403);
    }

    public function test_custodian_can_view_form_and_missing_document_returns_404(): void
    {
        $this->saveFixtureSnapshot(1);
        $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->getJson('/api/issuance?mode=form&document_id=1')->assertOk()->assertJsonPath('reference_type', 'PAR');
        $this->getJson('/api/issuance?mode=form&document_id=99')->assertStatus(404);
    }
    public function test_history_keeps_returned_documents_and_is_paginated_and_searchable(): void
    {
        DB::table('issuance')->update(['status_id' => 3]);
        for ($id = 2; $id <= 13; $id++) {
            DB::table('accountability_document')->insert(['accountability_document_id' => $id, 'reference_type' => 'PAR', 'accountability_reference_number' => 'HISTORY-'.$id, 'issued_to_user_id' => 2]);
        }
        $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->getJson('/api/issuance?mode=history&per_page=10')->assertOk()->assertJsonPath('total', 13)->assertJsonCount(10, 'data');
        $this->getJson('/api/issuance?mode=history&search=HISTORY-13')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.accountability_document_id', 13);
        $this->getJson('/api/issuance?mode=history&page=2&per_page=10')->assertOk()->assertJsonCount(3, 'data');
    }

    public function test_legacy_ics_without_issuer_remains_viewable_during_inspection(): void
    {
        DB::table('accountability_document')->where('accountability_document_id', 1)
            ->update(['reference_type' => 'ICS', 'issued_by_user_id' => null]);
        $this->reviewedFixture();
        DB::table('asset')->update(['status_id' => 2]);
        DB::statement('CREATE TABLE inspection_assignment (asset_id INTEGER, status TEXT)');
        DB::table('inspection_assignment')->insert(['asset_id' => 1, 'status' => 'In Progress']);
        $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->getJson('/api/issuance?mode=form&document_id=2')->assertOk()
            ->assertJsonPath('reference_type', 'ICS')->assertJsonPath('issued_by.name', '')
            ->assertJsonPath('issued_by.position', '')->assertJsonPath('issued_to.name', 'Original Recipient')
            ->assertJsonCount(1, 'items');
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseHas('inspection_assignment', ['asset_id' => 1, 'status' => 'In Progress']);
        $this->getJson('/api/issuance?mode=form&document_id=2')->assertOk()->assertJsonPath('issued_by.name', '');
    }

    public function test_missing_recipient_and_deleted_issuer_leave_blank_signatories(): void
    {
        DB::table('accountability_document')->where('accountability_document_id', 1)
            ->update(['issued_to_user_id' => null, 'issued_by_user_id' => 999]);
        $this->reviewedFixture();
        $form = app(IssuanceForm::class)->readForView(2);
        $this->assertSame(['name' => '', 'position' => ''], $form['issued_to']);
        $this->assertSame(['name' => '', 'position' => ''], $form['issued_by']);
        $this->assertCount(1, $form['items']);
    }


    private function saveFixtureSnapshot(int $id, bool $legacy = false): array
    {
        $payload = DB::transaction(fn () => app(IssuanceForm::class)->captureNewDocument($id));
        if ($legacy) {
            // Historical saved-payload fixture, not a runtime reconstruction path.
            $payload['legacy'] = true;
            DB::table('issuance_form_snapshots')->where('accountability_document_id', $id)->update(['payload' => json_encode($payload)]);
        }
        return $payload;
    }

    private function reviewedFixture(): void
    {
        DB::table('accountability_document')->where('accountability_document_id', 1)->update(['accountability_document_id' => 2]);
        DB::table('issuance')->where('accountability_document_id', 1)->update(['accountability_document_id' => 2]);
    }

    private function businessState(): array
    {
        $out = [];
        foreach (['accountability_document','issuance','issuance_form_snapshots','asset','asset_transfer_logs'] as $table) {
            $out[$table] = DB::table($table)->get()->toJson();
        }
        return $out;
    }

    public function test_reviewed_legacy_gets_are_select_only_and_do_not_save(): void
    {
        $this->reviewedFixture();
        $before = $this->businessState();
        $queries = [];
        DB::listen(function ($event) use (&$queries) { $queries[] = $event->sql; });
        for ($i = 0; $i < 2; $i++) {
            $this->withSession(['user_id'=>1,'user_type'=>'Property Custodian','user_type_id'=>2])
                ->getJson('/api/issuance?mode=form&document_id=2')->assertOk()
                ->assertJsonPath('provenance.kind', 'legacy_current_data_reconstruction')
                ->assertJsonPath('provenance.persisted', false)->assertJsonPath('provenance.recorded_issuance_date', '2026-09-06')
                ->assertJsonStructure(['provenance'=>['generated_at','notice']]);
        }
        foreach ($queries as $sql) $this->assertDoesNotMatchRegularExpression('/^\s*(insert|update|delete|replace|create|alter|drop|truncate)\b/i', $sql);
        $this->assertSame($before, $this->businessState());
        $this->assertDatabaseCount('issuance_form_snapshots', 0);
    }

    public function test_unreviewed_missing_snapshot_fails_without_writing(): void
    {
        $before = $this->businessState();
        $this->withSession(['user_id'=>1,'user_type'=>'Property Custodian','user_type_id'=>2])
            ->getJson('/api/issuance?mode=form&document_id=1')->assertConflict()->assertJsonPath('message',
                'Issuance snapshot is missing. This accountability record requires review; no snapshot was generated.');
        $this->assertSame($before, $this->businessState());
        $this->assertSame(range(2, 18), \App\Services\HistoricalIssuancePolicy::DOCUMENT_IDS);
        $this->assertFalse(\App\Services\HistoricalIssuancePolicy::allowsTransientView(19));
    }

    public function test_legacy_transfer_guard_has_no_business_writes(): void
    {
        $this->reviewedFixture();
        DB::table('asset')->update(['status_id'=>2]);
        $before = $this->businessState();
        $queries = [];
        DB::listen(function ($event) use (&$queries) { $queries[] = $event->sql; });
        $this->withSession(['user_id'=>1,'user_type'=>'Property Custodian','user_type_id'=>2])
            ->postJson('/api/issuance',['action'=>'transfer','asset_id'=>1,'new_user_id'=>3,'accountability_reference_number_transfer'=>'BLOCKED','handover_confirmed'=>true,'remarks'=>'Reassignment'])
            ->assertConflict()->assertJsonPath('message','Historical accountability record requires review before transfer.');
        foreach ($queries as $sql) $this->assertDoesNotMatchRegularExpression('/^\s*(insert|update|delete|replace)\b/i', $sql);
        $this->assertSame($before,$this->businessState());
    }

    public function test_new_snapshot_requires_business_transaction(): void
    {
        $this->expectException(\LogicException::class);
        app(IssuanceForm::class)->captureNewDocument(1);
    }

    public function test_single_and_bulk_snapshot_failure_roll_back_business_rows(): void
    {
        DB::table('asset')->update(['status_id'=>1,'condition_rate_id'=>1]);
        DB::table('asset')->insert(['asset_id'=>2,'article_id'=>1,'property_number'=>'FAIL-2','asset_value'=>5000,'status_id'=>1,'condition_rate_id'=>1]);
        $before=$this->businessState();
        $this->app->instance(IssuanceForm::class, new class extends IssuanceForm {
            public function captureNewDocument(int $id): array { throw new \RuntimeException('Injected snapshot failure'); }
        });
        foreach ([['action'=>'issue','asset_id'=>1,'user_id'=>2,'accountability_reference_number'=>'FAIL-SINGLE'],
            ['action'=>'issue_bulk','asset_ids'=>[1,2],'user_id'=>2,'accountability_reference_number_ics'=>'FAIL-ICS','accountability_reference_number_par'=>'FAIL-PAR']] as $payload) {
            $this->withSession(['user_id'=>1,'user_type'=>'Property Custodian','user_type_id'=>2])->postJson('/api/issuance',$payload)->assertStatus(500);
            $this->assertSame($before,$this->businessState());
        }
    }

}
