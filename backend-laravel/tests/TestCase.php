<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->app->instance(\App\Services\SettingsAuthSchemaPrerequisites::class,
            new class extends \App\Services\SettingsAuthSchemaPrerequisites {
                protected function assertTables(array $tables): void
                {
                    // SQLite suites own their business fixtures. Exact schema is tested on MariaDB.
                    if (\Illuminate\Support\Facades\DB::connection()->getDriverName() !== 'sqlite') {
                        parent::assertTables($tables);
                    }
                }
            });
    }
}
