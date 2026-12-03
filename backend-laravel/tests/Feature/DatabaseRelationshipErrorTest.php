<?php

namespace Tests\Feature;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Route;
use PDOException;
use Tests\TestCase;

class DatabaseRelationshipErrorTest extends TestCase
{
    public function test_linked_record_deletion_returns_a_safe_conflict(): void
    {
        $this->registerFailure(1451);
        $this->getJson('/api/relationship-error-test')->assertStatus(409)
            ->assertJson(['success' => false])
            ->assertJsonPath('message', 'This record is used by other records and cannot be deleted or changed. Preserve it for history; deactivate it where available.')
            ->assertDontSee('private_table');
    }

    public function test_missing_parent_returns_a_validation_error(): void
    {
        $this->registerFailure(1452);
        $this->getJson('/api/relationship-error-test')->assertStatus(422)
            ->assertJsonPath('message', 'A selected related record no longer exists. Refresh the page and select a valid record.')
            ->assertDontSee('private_table');
    }

    private function registerFailure(int $code): void
    {
        Route::get('/api/relationship-error-test', function () use ($code) {
            $previous = new PDOException('Internal database constraint details');
            $previous->errorInfo = ['23000', $code, 'Internal database constraint details'];
            throw new QueryException('mysql', 'delete from private_table', [], $previous);
        });
    }
}
