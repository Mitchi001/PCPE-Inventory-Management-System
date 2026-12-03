<?php

namespace App\Services;

use PDO;
use RuntimeException;

/** Reads metadata and fingerprints only. Never repairs drift or runs SQL artifacts. */
final class DatabaseBaselineValidator
{
    public const BASELINE = 'pcpe-phase1a-v1';
    public const MANIFEST_SHA256 = '65e3d45e555732fec5ff882c476c13895e026910225e71d5a519f4d4690f3ddd';

    private array $schema;

    public function __construct(private PDO $pdo, private string $target, string $package)
    {
        DatabaseBaseline::assertIsolatedTarget($target);
        $this->identity();
        if (hash_file('sha256', $package.'/manifest.json') !== self::MANIFEST_SHA256) {
            throw new RuntimeException('Frozen baseline manifest does not match the approved hash.');
        }
        $manifest = json_decode(file_get_contents($package.'/manifest.json'), true, 512, JSON_THROW_ON_ERROR);
        foreach (['schema.sql', 'schema.json', 'reference-data.json', 'README.md'] as $file) {
            if (hash_file('sha256', $package.'/'.$file) !== ($manifest['files'][$file]['sha256'] ?? null)) {
                throw new RuntimeException('Frozen baseline artifact mismatch: '.$file);
            }
        }
        $this->schema = json_decode(file_get_contents($package.'/schema.json'), true, 512, JSON_THROW_ON_ERROR);
    }

    public function identity(): void
    {
        if ($this->pdo->query('SELECT DATABASE()')->fetchColumn() !== $this->target) {
            throw new RuntimeException('Connected database differs from the explicit target.');
        }
    }

    public function read(string $sql, array $bindings = []): array
    {
        $this->identity();
        if (!preg_match('/^(SELECT|SHOW)\b/i', $sql)) {
            throw new RuntimeException('Read-only validator query required.');
        }
        $statement = $this->pdo->prepare($sql);
        $statement->execute($bindings);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    public function metadata(): array
    {
        $db = [$this->target];
        return [
            'tables' => $this->read("SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME", $db),
            'columns' => $this->read('SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,CHARACTER_SET_NAME,COLLATION_NAME,COLUMN_COMMENT,GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME,ORDINAL_POSITION', $db),
            'indexes' => $this->read('SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME,COLLATION,SUB_PART,NULLABLE,INDEX_TYPE,INDEX_COMMENT FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX', $db),
            'fks' => $this->read('SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=? AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION', $db),
            'checks' => $this->read('SELECT TABLE_NAME,CONSTRAINT_NAME,CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? ORDER BY TABLE_NAME,CONSTRAINT_NAME', $db),
        ];
    }

    /** Exact schema verification allows a registry only as a separately validated object. */
    public function validate(): array
    {
        $metadata = $this->metadata();
        foreach ($metadata as $section => $rows) {
            $business = array_values(array_filter($rows, fn (array $r) => $r['TABLE_NAME'] !== 'migrations'));
            if ($business !== $this->schema[$section]) {
                throw new RuntimeException('Baseline drift in '.$section.'; no automatic repair is permitted.');
            }
        }
        $defaults = $this->read('SELECT DEFAULT_CHARACTER_SET_NAME,DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?', [$this->target]);
        if ($defaults !== [$this->schema['database_defaults']]) {
            throw new RuntimeException('Database charset/collation differs from the baseline.');
        }
        foreach ([
            "SELECT TABLE_NAME FROM information_schema.VIEWS WHERE TABLE_SCHEMA=?",
            'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=?',
            'SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=?',
            'SELECT EVENT_NAME FROM information_schema.EVENTS WHERE EVENT_SCHEMA=?',
        ] as $query) {
            if ($this->read($query, [$this->target])) {
                throw new RuntimeException('Unexpected view, trigger, routine or event.');
            }
        }
        foreach ($this->schema['create_table_sql'] as $table => $expected) {
            $row = $this->read('SHOW CREATE TABLE `'.$table.'`')[0];
            $actual = preg_replace('/ AUTO_INCREMENT=\d+/', '', $row['Create Table']);
            if ($actual !== $expected) {
                throw new RuntimeException('CREATE definition differs for '.$table);
            }
        }
        return $metadata;
    }

    /** Fixed column/PK order, length-delimited JSON rows; never returns raw business values. */
    public function snapshot(): array
    {
        $metadata = $this->validate();
        foreach ($metadata as &$rows) {
            $rows = array_values(array_filter($rows, fn (array $r) => $r['TABLE_NAME'] !== 'migrations'));
        }
        unset($rows);
        $fingerprints = [];
        foreach ($this->schema['tables'] as $table) {
            $name = $table['TABLE_NAME'];
            $keys = array_values(array_filter($this->schema['indexes'],
                fn (array $i) => $i['TABLE_NAME'] === $name && $i['INDEX_NAME'] === 'PRIMARY'));
            $order = implode(',', array_map(fn (array $i) => '`'.$i['COLUMN_NAME'].'`', $keys));
            $this->identity();
            $statement = $this->pdo->query('SELECT * FROM `'.$name.'` ORDER BY '.$order);
            $hash = hash_init('sha256');
            $count = 0;
            while ($row = $statement->fetch(PDO::FETCH_ASSOC)) {
                $encoded = json_encode($row, JSON_THROW_ON_ERROR);
                hash_update($hash, strlen($encoded).':'.$encoded);
                $count++;
            }
            $fingerprints[$name] = ['rows' => $count, 'sha256' => hash_final($hash)];
        }
        $sequences = $this->read("SELECT TABLE_NAME,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME<>'migrations' ORDER BY TABLE_NAME", [$this->target]);
        return ['metadata' => $metadata, 'rows' => $fingerprints, 'auto_increment' => $sequences];
    }

    /** Only an exact standard Laravel repository with the single adopted marker is accepted. */
    public function registryState(array $metadata, string $collation): string
    {
        $tables = array_values(array_filter($metadata['tables'], fn (array $r) => $r['TABLE_NAME'] === 'migrations'));
        if (!$tables) {
            return 'absent';
        }
        if ($tables !== [['TABLE_NAME' => 'migrations', 'ENGINE' => 'InnoDB', 'TABLE_COLLATION' => $collation]]) {
            throw new RuntimeException('Unexpected migrations table engine/collation.');
        }
        $columns = array_values(array_filter($metadata['columns'], fn (array $r) => $r['TABLE_NAME'] === 'migrations'));
        $expected = [];
        foreach (['id' => 'int(10) unsigned', 'migration' => 'varchar(255)', 'batch' => 'int(11)'] as $name => $type) {
            $expected[] = ['TABLE_NAME' => 'migrations', 'COLUMN_NAME' => $name, 'ORDINAL_POSITION' => count($expected) + 1,
                'COLUMN_TYPE' => $type, 'IS_NULLABLE' => 'NO', 'COLUMN_DEFAULT' => null,
                'EXTRA' => $name === 'id' ? 'auto_increment' : '',
                'CHARACTER_SET_NAME' => $name === 'migration' ? 'utf8mb4' : null,
                'COLLATION_NAME' => $name === 'migration' ? $collation : null,
                'COLUMN_COMMENT' => '', 'GENERATION_EXPRESSION' => null];
        }
        $indexes = array_values(array_filter($metadata['indexes'], fn (array $r) => $r['TABLE_NAME'] === 'migrations'));
        $expectedIndexes = [['TABLE_NAME' => 'migrations', 'INDEX_NAME' => 'PRIMARY', 'NON_UNIQUE' => 0,
            'SEQ_IN_INDEX' => 1, 'COLUMN_NAME' => 'id', 'COLLATION' => 'A', 'SUB_PART' => null,
            'NULLABLE' => '', 'INDEX_TYPE' => 'BTREE', 'INDEX_COMMENT' => '']];
        $extra = array_filter(array_merge($metadata['fks'], $metadata['checks']), fn (array $r) => $r['TABLE_NAME'] === 'migrations');
        if ($columns !== $expected || $indexes !== $expectedIndexes || $extra) {
            throw new RuntimeException('Unexpected migrations table structure.');
        }
        $rows = $this->read('SELECT id,migration,batch FROM migrations ORDER BY id');
        if ($rows !== [['id' => 1, 'migration' => DatabaseBaseline::MARKER, 'batch' => 1]]) {
            throw new RuntimeException('Unexpected migrations contents; empty/partial repositories also require manual review.');
        }
        return 'adopted';
    }
}
