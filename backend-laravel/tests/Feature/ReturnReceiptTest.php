<?php

namespace Tests\Feature;

use App\Services\AssetReturnWorkflow;
use App\Services\ReturnReceipt;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

class ReturnReceiptTest extends AssetWorkflowTest
{
    protected function setUp(): void
    {
        parent::setUp();
        foreach ([
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, reference_type TEXT, accountability_reference_number TEXT, issued_to_user_id INTEGER)',
            'CREATE TABLE issuance_form_snapshots (accountability_document_id INTEGER PRIMARY KEY, payload TEXT)',
            'ALTER TABLE user ADD first_name TEXT', 'ALTER TABLE user ADD last_name TEXT', 'ALTER TABLE user ADD position TEXT',
        ] as $sql) DB::statement($sql);
        (require database_path('migrations-history/pre-baseline/2026_09_26_000001_create_return_receipts.php'))->up();
    }

    private function icsReturn(string $type = 'ICS'): void
    {
        DB::table('user_type')->insert(['user_type_id' => 2, 'role' => 'Property Custodian']);
        DB::table('user')->insert(['user_id' => 2, 'user_type_id' => 2, 'status_id' => 16, 'first_name' => 'Juan', 'last_name' => 'Cruz', 'position' => 'Property Custodian']);
        DB::table('accountability_document')->insert(['accountability_document_id' => 10, 'reference_type' => $type, 'accountability_reference_number' => 'ICS-2026-10', 'issued_to_user_id' => 7]);
        DB::table('issuance')->update(['accountability_document_id' => 10]);
        DB::table('issuance_form_snapshots')->insert(['accountability_document_id' => 10, 'payload' => json_encode([
            'reference_type' => $type, 'reference_number' => 'ICS-2026-10', 'entity_name' => 'BISU',
            'issued_to' => ['name' => 'Original Holder', 'position' => 'Teacher'],
            'items' => [['asset_id' => 1, 'description' => 'Printer', 'property_number' => 'PCPE-001', 'quantity' => 50]],
        ])]);
        DB::table('asset_return')->insert(['maintenance_log_id' => 1, 'asset_id' => 1, 'issuance_id' => 1, 'accountability_document_id' => 10, 'status' => 'approved', 'approved_by_user_id' => 2, 'approved_at' => now()]);
    }

    private function receiveIcs(): void
    {
        app(AssetReturnWorkflow::class)->receive(1, 2, ['asset_identifier' => 'QR-001', 'received_location' => 'Property Office', 'receipt_notes' => 'Printer and cable received.']);
    }

    public function test_ics_receipt_is_immutable_numbered_and_single_quantity(): void
    {
        $this->icsReturn();
        $this->assertDatabaseCount('return_receipts', 0);
        $this->receiveIcs();
        $saved = DB::table('return_receipts')->first();
        $payload = json_decode($saved->payload, true);
        $this->assertSame('Original Holder', $payload['returned_by']['name']);
        $this->assertSame('Juan Cruz', $payload['received_by']['name']);
        $this->assertSame(1, $payload['items'][0]['quantity']);
        $this->assertStringEndsWith('-000001', $payload['receipt_number']);
        $this->assertStringContainsString('Printer and cable', $payload['items'][0]['remarks']);
        DB::table('accountability_document')->update(['accountability_reference_number' => 'EDITED']);
        DB::table('user')->update(['first_name' => 'Changed']);
        DB::table('asset')->update(['property_number' => 'CHANGED']);
        $this->assertSame((int) $saved->id, app(ReturnReceipt::class)->capture(1));
        $this->assertSame($saved->payload, DB::table('return_receipts')->value('payload'));
        $this->assertDatabaseCount('return_receipts', 1);
    }

    public function test_par_return_does_not_create_rrsp(): void
    {
        $this->icsReturn('PAR');
        $this->receiveIcs();
        $this->assertDatabaseCount('return_receipts', 0);
    }

    public function test_duplicate_submission_does_not_consume_a_number_and_next_return_gets_next_number(): void
    {
        $this->icsReturn(); $this->receiveIcs();
        try { $this->receiveIcs(); $this->fail('Duplicate receipt'); }
        catch (HttpException $e) { $this->assertSame(409, $e->getStatusCode()); }
        $this->assertDatabaseCount('return_receipts', 1);
        $this->assertSame(1, (int) DB::table('return_receipt_sequences')->value('last_number'));
        DB::table('issuance')->where('issuance_id', 1)->update(['status_id' => 2]);
        DB::table('asset_maintenance_log')->insert(['maintenance_log_id' => 2, 'asset_id' => 1, 'maintenance_type' => 'Return Request']);
        DB::table('asset_return')->insert(['maintenance_log_id' => 2, 'asset_id' => 1, 'issuance_id' => 1, 'accountability_document_id' => 10, 'status' => 'approved', 'approved_by_user_id' => 2, 'approved_at' => now()]);
        app(AssetReturnWorkflow::class)->receive(2, 2, ['asset_identifier' => 'QR-001', 'received_location' => 'Property Office', 'receipt_notes' => 'Received again.']);
        $this->assertStringEndsWith('-000002', DB::table('return_receipts')->where('maintenance_log_id', 2)->value('receipt_number'));
    }

    public function test_approval_alone_cannot_create_receipt(): void
    {
        $this->icsReturn();
        try { app(ReturnReceipt::class)->capture(1); $this->fail('Receipt before handover'); }
        catch (HttpException $e) { $this->assertSame(409, $e->getStatusCode()); }
        $this->assertDatabaseCount('return_receipts', 0);
    }

    public function test_incomplete_signatory_rolls_back_physical_receipt(): void
    {
        $this->icsReturn();
        DB::table('user')->where('user_id', 2)->update(['first_name' => '', 'last_name' => '']);
        try { $this->receiveIcs(); $this->fail('Missing receiving officer'); }
        catch (HttpException $e) { $this->assertSame(422, $e->getStatusCode()); }
        $this->assertDatabaseHas('issuance', ['status_id' => 2]);
        $this->assertDatabaseHas('asset_return', ['status' => 'approved', 'received_at' => null]);
        $this->assertDatabaseCount('return_receipts', 0);
    }

    public function test_saved_receipt_api_permissions_filters_and_detail(): void
    {
        $this->icsReturn(); $this->receiveIcs();
        $this->getJson('/api/return-receipts')->assertUnauthorized();
        $this->withSession(['user_id' => 2, 'user_type_id' => 2])->getJson('/api/return-receipts?search=Original')->assertOk()->assertJsonPath('total', 1);
        $this->getJson('/api/return-receipts?id=1')->assertOk()->assertJsonPath('receipt.ics_number', 'ICS-2026-10');
        $this->getJson('/api/return-receipts?search=unmatched')->assertOk()->assertJsonPath('total', 0);
        $this->getJson('/api/return-receipts?date_to=2099-01-01')->assertOk()->assertJsonPath('total', 1);
        DB::table('user_type')->where('user_type_id', 2)->update(['role' => 'End User']);
        $this->getJson('/api/return-receipts?id=1')->assertForbidden();
    }
}
