<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class NotificationReadStateTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE user (user_id INTEGER PRIMARY KEY, status_id INTEGER)');
        DB::table('user')->insert([['user_id' => 1, 'status_id' => 16], ['user_id' => 2, 'status_id' => 16], ['user_id' => 3, 'status_id' => 17]]);
        (require database_path('migrations/2026_12_01_000001_create_notification_read_receipts.php'))->up();
    }

    public function test_authentication_is_required_for_both_operations(): void
    {
        $this->getJson('/api/notification-read-state')->assertUnauthorized();
        $this->postJson('/api/notification-read-state', ['ids' => ['finding-1-pending']])->assertUnauthorized();
        $this->withSession(['user_id' => 3])->getJson('/api/notification-read-state')->assertUnauthorized();
    }

    public function test_receipts_are_private_idempotent_and_persist_across_sessions(): void
    {
        $this->withSession(['user_id' => 1])->postJson('/api/notification-read-state', ['ids' => ['finding-1-pending', 'finding-2-recheck'], 'user_id' => 2])->assertOk();
        $this->flushSession();
        $this->withSession(['user_id' => 1])->getJson('/api/notification-read-state')->assertExactJson(['read_ids' => ['finding-1-pending', 'finding-2-recheck']]);
        $first = DB::table('notification_read_receipt')->where('notification_key', 'finding-1-pending')->value('read_at');
        $this->travel(10)->minutes();
        $this->postJson('/api/notification-read-state', ['ids' => ['finding-1-pending']])->assertOk();
        $this->assertSame($first, DB::table('notification_read_receipt')->where('notification_key', 'finding-1-pending')->value('read_at'));
        $this->assertDatabaseCount('notification_read_receipt', 2);
        $this->withSession(['user_id' => 2])->getJson('/api/notification-read-state')->assertExactJson(['read_ids' => []]);
        $this->postJson('/api/notification-read-state', ['ids' => ['finding-1-pending']])->assertOk();
        $this->assertDatabaseCount('notification_read_receipt', 3);
    }

    public function test_another_update_remains_unread_and_marking_read_does_not_change_the_finding(): void
    {
        DB::statement('CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, discrepancy_status TEXT)');
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'discrepancy_status' => 'recheck']);
        $this->withSession(['user_id' => 1])->postJson('/api/notification-read-state', ['ids' => ['finding-1-pending', 'finding-1-recheck']])->assertOk();
        $this->assertDatabaseHas('inventory_count', ['inventory_count_id' => 1, 'discrepancy_status' => 'recheck']);
        $this->getJson('/api/notification-read-state')->assertJsonMissing(['finding-1-confirmed']);
    }

    public function test_invalid_or_oversized_batches_are_rejected_without_writes(): void
    {
        foreach ([[], ['ids' => []], ['ids' => ['same', 'same']], ['ids' => ['../bad']], ['ids' => [str_repeat('a', 192)]], ['ids' => array_map(fn ($i) => 'finding-'.$i, range(1, 501))]] as $payload) {
            $this->withSession(['user_id' => 1])->postJson('/api/notification-read-state', $payload)->assertUnprocessable();
        }
        $this->assertDatabaseCount('notification_read_receipt', 0);
    }

    public function test_missing_storage_returns_a_retryable_error(): void
    {
        Schema::drop('notification_read_receipt');
        $this->withSession(['user_id' => 1])->getJson('/api/notification-read-state')->assertStatus(503);
        $this->postJson('/api/notification-read-state', ['ids' => ['finding-1']])->assertStatus(503);
    }
}
