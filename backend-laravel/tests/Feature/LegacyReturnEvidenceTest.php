<?php

namespace Tests\Feature;

use App\Services\LegacyReturnEvidence;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class LegacyReturnEvidenceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, accountability_document_id INTEGER, status_id INTEGER, date_issued TEXT, date_returned TEXT)');
        DB::statement('CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)');
        DB::table('accountability_document')->insert(['accountability_document_id'=>1,'issued_to_user_id'=>2]);
        DB::table('issuance')->insert(['issuance_id'=>4,'asset_id'=>13,'accountability_document_id'=>1,'status_id'=>3,'date_issued'=>'2026-03-08','date_returned'=>'2026-09-05']);
    }

    private function row(array $changes = []): array
    {
        return array_replace(['asset_id'=>13,'requested_by_user_id'=>2,'maintenance_type'=>'Return Request','maintenance_status'=>'resolved','created_at'=>'2026-09-05 09:52:55'], $changes);
    }

    public function test_resolved_legacy_request_uses_matching_returned_issuance_without_writes(): void
    {
        $result = app(LegacyReturnEvidence::class)->attach([$this->row()]);
        $this->assertSame('2026-09-05', $result[0]['return_issuance_closed_at']);
        $this->assertSame(4, $result[0]['return_issuance_id']);
        $this->assertArrayNotHasKey('return_received_at', $result[0]);
        $this->assertDatabaseCount('issuance', 1);
    }

    public function test_unrelated_or_open_requests_cannot_inherit_a_prior_return(): void
    {
        foreach ([['requested_by_user_id'=>9],['asset_id'=>99],['created_at'=>'2026-09-06'],['created_at'=>'2026-01-01'],['maintenance_status'=>'scheduled'],['maintenance_type'=>'Repair'],['return_workflow_status'=>'approved'],['return_workflow_id'=>2]] as $change) {
            $row = $this->row($change);
            $this->assertSame([$row], app(LegacyReturnEvidence::class)->attach([$row]));
        }
    }

    public function test_ambiguous_history_does_not_guess_which_issuance_was_returned(): void
    {
        DB::table('issuance')->insert(['issuance_id'=>5,'asset_id'=>13,'accountability_document_id'=>1,'status_id'=>3,'date_issued'=>'2026-03-09','date_returned'=>'2026-09-05']);
        $row = $this->row();
        $this->assertSame([$row], app(LegacyReturnEvidence::class)->attach([$row]));
    }
}
