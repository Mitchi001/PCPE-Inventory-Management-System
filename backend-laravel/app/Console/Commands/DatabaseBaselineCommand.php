<?php

namespace App\Console\Commands;

use App\Services\DatabaseBaseline;
use App\Services\DatabaseBaselineValidator;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use PDO;
use RuntimeException;
use Throwable;

final class DatabaseBaselineCommand extends Command
{
    protected $signature = 'database:baseline {operation : verify or adopt} {--target= : Explicit isolated database name}';
    protected $description = 'Verify or rehearse baseline adoption on an explicitly named isolated MariaDB database';

    public function handle(): int
    {
        $name = 'pcpe_baseline_target';
        try {
            $operation = (string) $this->argument('operation');
            if (!in_array($operation, ['verify', 'adopt'], true)) {
                throw new RuntimeException('Supported operations: verify, adopt.');
            }
            $target = $this->option('target');
            DatabaseBaseline::assertIsolatedTarget($target);
            $config = config('database.connections.mysql');
            if (!$config || !empty($config['url']) || !empty($config['read']) || !empty($config['write']) || !empty($config['prefix'])) {
                throw new RuntimeException('A direct unprefixed MySQL connection without URL/read-write overrides is required.');
            }
            $config['database'] = $target;
            $config['timezone'] = '+00:00';
            $config['options'][PDO::ATTR_PERSISTENT] = false;
            config(['database.connections.'.$name => $config]);
            DB::purge($name);
            $connection = DB::connection($name);
            $validator = new DatabaseBaselineValidator($connection->getPdo(), $target,
                database_path('baseline/'.DatabaseBaselineValidator::BASELINE));
            $baseline = new DatabaseBaseline($connection, $validator);
            $this->line(json_encode($operation === 'adopt' ? $baseline->adopt() : $baseline->verify(), JSON_THROW_ON_ERROR));
            return self::SUCCESS;
        } catch (Throwable $error) {
            // Avoid printing SQL bindings, connection credentials or business values.
            $message = $error instanceof RuntimeException && !$error instanceof \PDOException
                && !$error instanceof \Illuminate\Database\QueryException
                ? $error->getMessage() : 'Database operation failed; adoption stopped. Inspect isolated state before retrying.';
            $this->error($message);
            return self::FAILURE;
        } finally {
            DB::purge($name);
        }
    }
}
