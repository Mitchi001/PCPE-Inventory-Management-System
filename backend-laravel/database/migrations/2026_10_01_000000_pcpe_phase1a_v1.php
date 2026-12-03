<?php

use App\Services\DatabaseBaseline;
use App\Services\DatabaseBaselineValidator;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $connection = DB::connection($this->getConnection());
        DatabaseBaseline::assertIsolatedTarget($connection->getDatabaseName());
        DatabaseBaseline::assertMigrationPathIsolation();
        (new DatabaseBaselineValidator($connection->getPdo(), $connection->getDatabaseName(),
            database_path('baseline/'.DatabaseBaselineValidator::BASELINE)))->validate();
    }

    public function down(): void
    {
        throw new RuntimeException('The pcpe-phase1a-v1 baseline is forward-only. Adoption cannot be rolled back by historical down() methods or by dropping business tables.');
    }
};
