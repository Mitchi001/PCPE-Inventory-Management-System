<?php

namespace App\Services;

use Illuminate\Database\Connection;
use Illuminate\Database\Migrations\DatabaseMigrationRepository;
use RuntimeException;

final class DatabaseBaseline
{
    public const MARKER = '2026_10_01_000000_pcpe_phase1a_v1';

    public function __construct(private Connection $connection, private DatabaseBaselineValidator $validator) {}

    public static function assertIsolatedTarget(?string $target): void
    {
        if (!is_string($target) || strlen($target) > 64 || !preg_match('/^pcpe_phase1b2_[a-z0-9_]+$/D', $target)) {
            throw new RuntimeException('Explicit isolated target required: pcpe_phase1b2_*. Production adoption is disabled in Phase 1B-2.');
        }
    }

    public static function assertMigrationPathIsolation(): void
    {
        // No alternate paths may bypass the default-directory boundary in this rehearsal.
        if (app('migrator')->paths()) {
            throw new RuntimeException('Additional registered migration paths require review.');
        }
        $canonical = database_path('migration-markers/'.self::MARKER.'.php');
        $active = database_path('migrations/'.self::MARKER.'.php');
        if (!is_file($active) || !is_file($canonical) || hash_file('sha256', $active) !== hash_file('sha256', $canonical)) {
            throw new RuntimeException('Active path must contain the exact reviewed baseline marker. Historical files must be isolated first.');
        }
        foreach (glob(database_path('migrations').'/*.php') as $file) {
            $name = basename($file, '.php');
            if (!preg_match('/^\d{4}_\d{2}_\d{2}_\d{6}_[a-z0-9_]+$/D', $name)
                || ($name !== self::MARKER && strcmp($name, self::MARKER) <= 0)) {
                throw new RuntimeException('Historical/unreviewed migration remains active: '.$name);
            }
        }
    }

    public function verify(): array
    {
        $snapshot = $this->validator->snapshot();
        $registry = $this->validator->registryState($this->validator->metadata(), $this->connection->getConfig('collation'));
        return $this->result($registry, $snapshot);
    }

    public function adopt(): array
    {
        self::assertIsolatedTarget($this->connection->getDatabaseName());
        self::assertMigrationPathIsolation();
        $this->validator->identity();
        $pdo = $this->connection->getPdo();
        if ($pdo->inTransaction()) {
            throw new RuntimeException('Adoption requires no open transaction: repository DDL commits implicitly.');
        }
        $lock = 'pcpe:baseline:'.substr(hash('sha256', $this->connection->getDatabaseName()), 0, 40);
        $statement = $pdo->prepare('SELECT GET_LOCK(?, 0)');
        $statement->execute([$lock]);
        if ((int) $statement->fetchColumn() !== 1) {
            throw new RuntimeException('Another adoption holds the deployment lock.');
        }
        try {
            $before = $this->validator->snapshot();
            $state = $this->validator->registryState($this->validator->metadata(), $this->connection->getConfig('collation'));
            if ($before !== $this->validator->snapshot()) {
                throw new RuntimeException('Business state changed during preflight; stop all writers.');
            }
            if ($state === 'absent') {
                $this->validator->identity();
                $repository = new DatabaseMigrationRepository(app('db'), 'migrations');
                $repository->setSource($this->connection->getName());
                $repository->createRepository();
                // This is a record of verified adoption, not execution of historical up() methods.
                $repository->log(self::MARKER, 1);
            }
            $after = $this->validator->snapshot();
            $this->validator->registryState($this->validator->metadata(), $this->connection->getConfig('collation'));
            if ($before !== $after) {
                throw new RuntimeException('Post-adoption business-state mismatch. Stop; do not automatically repair or roll back.');
            }
            return $this->result($state === 'adopted' ? 'safe-no-op' : 'adopted', $after);
        } finally {
            $statement = $pdo->prepare('SELECT RELEASE_LOCK(?)');
            $statement->execute([$lock]);
        }
    }

    private function result(string $status, array $snapshot): array
    {
        return ['baseline_id' => DatabaseBaselineValidator::BASELINE, 'database' => $this->connection->getDatabaseName(),
            'status' => $status, 'business_tables' => count($snapshot['rows']),
            'business_state_sha256' => hash('sha256', json_encode($snapshot, JSON_THROW_ON_ERROR)),
            'marker' => self::MARKER, 'baseline_batch' => 1];
    }
}
