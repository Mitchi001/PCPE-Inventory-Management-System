<?php

namespace App\Services;

use Illuminate\Database\Connection;
use RuntimeException;

/** Versioned, rerunnable finalization for the existing MySQL/MariaDB schema. */
class DatabaseRelationships
{
    public function __construct(private Connection $db) {}

    public function plan(): array
    {
        if (!in_array($this->db->getDriverName(), ['mysql', 'mariadb'], true)) {
            throw new RuntimeException('Relationship finalization requires MySQL or MariaDB.');
        }
        $schema = $this->db->getDatabaseName();
        $columns = [];
        foreach ($this->db->select('SELECT * FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?', [$schema]) as $column) {
            $columns[$column->TABLE_NAME][$column->COLUMN_NAME] = $column;
        }
        $foreignKeys = [];
        foreach ($this->db->select('SELECT k.*, r.DELETE_RULE, r.UPDATE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.TABLE_NAME = k.TABLE_NAME AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA = ? AND k.REFERENCED_TABLE_NAME IS NOT NULL', [$schema]) as $fk) {
            $foreignKeys[$fk->TABLE_NAME][$fk->COLUMN_NAME][] = $fk;
        }
        $engines = [];
        foreach ($this->db->select('SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [$schema]) as $table) {
            $engines[$table->TABLE_NAME] = $table->ENGINE;
        }
        $plan = ['database' => $schema, 'relationships' => [], 'changes' => [], 'errors' => []];
        $typeChanges = [];
        $constraintChanges = [];
        foreach ($this->definitions() as $relation) {
            ['table' => $table, 'column' => $column, 'parent' => $parent, 'key' => $key] = $relation;
            $label = "$table.$column -> $parent.$key";
            $child = $columns[$table][$column] ?? null;
            $target = $columns[$parent][$key] ?? null;
            if (!$child || !$target) {
                $plan['errors'][] = "$label: required table or column is missing.";
                continue;
            }
            if (($engines[$table] ?? '') !== 'InnoDB' || ($engines[$parent] ?? '') !== 'InnoDB') {
                $plan['errors'][] = "$label: both tables must use InnoDB.";
                continue;
            }
            $string = $target->DATA_TYPE === 'varchar';
            if (!$string && !in_array($target->DATA_TYPE, ['int', 'bigint'], true)) {
                $plan['errors'][] = "$label: unsupported parent type.";
                continue;
            }
            if ($child->EXTRA !== '') {
                $plan['errors'][] = "$label: generated/automatic child columns require manual review.";
                continue;
            }
            $childSql = 'c.'.$this->quote($column).($string ? ' COLLATE '.$this->quote($target->COLLATION_NAME) : '');
            $orphans = (int) $this->db->selectOne('SELECT COUNT(*) AS n FROM '.$this->quote($table).' c LEFT JOIN '.$this->quote($parent).' p ON '.$childSql.' = p.'.$this->quote($key).' WHERE c.'.$this->quote($column).' IS NOT NULL AND p.'.$this->quote($key).' IS NULL')->n;
            $plan['relationships'][] = $relation + ['orphans' => $orphans, 'child_type' => $child->COLUMN_TYPE, 'parent_type' => $target->COLUMN_TYPE];
            if ($orphans) {
                $plan['errors'][] = "$label: $orphans orphaned references; no records will be repaired or removed automatically.";
            }
            $existing = $foreignKeys[$table][$column] ?? [];
            if (count($existing) > 1 || ($existing && ($existing[0]->REFERENCED_TABLE_NAME !== $parent || $existing[0]->REFERENCED_COLUMN_NAME !== $key || (int) $existing[0]->ORDINAL_POSITION !== 1))) {
                $plan['errors'][] = "$label: unexpected existing foreign key; manual review required.";
                continue;
            }
            $dropDefault = false;
            if ($child->COLUMN_DEFAULT !== null && strtoupper($child->COLUMN_DEFAULT) !== 'NULL') {
                $default = trim($child->COLUMN_DEFAULT, "'");
                $dropDefault = !$this->db->table($parent)->where($key, $default)->exists();
            }
            $differentType = $child->COLUMN_TYPE !== $target->COLUMN_TYPE || ($string && $child->COLLATION_NAME !== $target->COLLATION_NAME);
            if ($differentType) {
                if ($existing) {
                    $plan['errors'][] = "$label: existing constraint prevents type conversion; manual review required.";
                    continue;
                }
                // Non-null values are already checked against the parent, so they
                // fit its range. Preserve nullability, valid defaults and comments.
                $definition = $target->COLUMN_TYPE;
                if ($string) $definition .= ' CHARACTER SET '.$target->CHARACTER_SET_NAME.' COLLATE '.$target->COLLATION_NAME;
                $definition .= $child->IS_NULLABLE === 'YES' ? ' NULL' : ' NOT NULL';
                if (!$dropDefault && $child->COLUMN_DEFAULT !== null) $definition .= ' DEFAULT '.$child->COLUMN_DEFAULT;
                $definition .= ' COMMENT '.$this->db->getPdo()->quote($child->COLUMN_COMMENT);
                $typeChanges[] = ['kind' => 'column', 'relationship' => $label, 'sql' => 'ALTER TABLE '.$this->quote($table).' MODIFY COLUMN '.$this->quote($column).' '.$definition];
            } elseif ($dropDefault) {
                $typeChanges[] = ['kind' => 'default', 'relationship' => $label, 'sql' => 'ALTER TABLE '.$this->quote($table).' ALTER COLUMN '.$this->quote($column).' DROP DEFAULT'];
            }
            $fk = $existing[0] ?? null;
            if ($fk && $fk->DELETE_RULE === $relation['delete'] && $fk->UPDATE_RULE === $relation['update']) continue;
            // MariaDB 10.4 cannot reuse the dropped constraint's name in the same
            // ALTER. The versioned name keeps replacement atomic and rerunnable.
            $name = 'fk_final_'.substr(hash('sha256', "$table.$column"), 0, 20);
            if ($fk && $fk->CONSTRAINT_NAME === $name) $name .= '_v2';
            // Replace a deletion rule in one ALTER; never leave it unprotected
            // between separate DROP and ADD statements.
            $sql = 'ALTER TABLE '.$this->quote($table).' '.($fk ? 'DROP FOREIGN KEY '.$this->quote($fk->CONSTRAINT_NAME).', ' : '').'ADD CONSTRAINT '.$this->quote($name).' FOREIGN KEY ('.$this->quote($column).') REFERENCES '.$this->quote($parent).' ('.$this->quote($key).') ON DELETE '.$relation['delete'].' ON UPDATE '.$relation['update'];
            $constraintChanges[] = ['kind' => $fk ? 'rule' : 'foreign_key', 'relationship' => $label, 'sql' => $sql];
        }
        $plan['changes'] = array_merge($typeChanges, $constraintChanges);
        return $plan;
    }

    public function apply(): array
    {
        if ((int) $this->db->selectOne('SELECT @@FOREIGN_KEY_CHECKS AS enabled')->enabled !== 1) {
            throw new RuntimeException('Foreign key checks must remain enabled.');
        }
        $lock = 'pcpe:relationships:'.substr(hash('sha256', $this->db->getDatabaseName()), 0, 24);
        if ((int) $this->db->selectOne('SELECT GET_LOCK(?, 0) AS acquired', [$lock])->acquired !== 1) {
            throw new RuntimeException('Another relationship finalization is running.');
        }
        try {
            $plan = $this->plan();
            if ($plan['errors']) throw new RuntimeException(implode("\n", $plan['errors']));
            if ($this->db->transactionLevel() > 0) throw new RuntimeException('Run schema finalization outside a transaction; MySQL DDL commits implicitly.');
            foreach ($plan['changes'] as $change) $this->db->statement($change['sql']);
            $verified = $this->plan();
            if ($verified['errors'] || $verified['changes']) throw new RuntimeException('Post-application verification failed; rerun the read-only audit.');
            return $plan + ['applied' => count($plan['changes'])];
        } finally {
            $this->db->select('SELECT RELEASE_LOCK(?)', [$lock]);
        }
    }

    private function quote(string $identifier): string
    {
        return '`'.str_replace('`', '``', $identifier).'`';
    }

    private function definitions(): array
    {
        return require database_path('schema/relationships.php');
    }
}
