<?php

namespace Tests\DatabaseBaseline;

use App\Services\DatabaseBaseline;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

final class BaselineAdoptionSafetyTest extends TestCase
{
    public static function invalidTargets(): array
    {
        return [[null], [''], ['pcpe_inventory_db'], ['pcpe_phase1b_fresh_old'],
            ['pcpe_phase1b2_'], ['pcpe_phase1b2_a`'], ['pcpe_phase1b2_a;DROP DATABASE x'],
            ['pcpe_phase1b2_a '], ['PCPE_phase1b2_a'], ['pcpe_phase1b2_'.str_repeat('a', 60)]];
    }

    #[DataProvider('invalidTargets')]
    public function test_missing_production_and_malformed_targets_are_rejected(?string $target): void
    {
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('Explicit isolated target required');
        DatabaseBaseline::assertIsolatedTarget($target);
    }

    public function test_an_explicit_isolated_target_is_accepted(): void
    {
        DatabaseBaseline::assertIsolatedTarget('pcpe_phase1b2_20261007_a1b2_existing');
        self::assertSame('2026_10_01_000000_pcpe_phase1a_v1', DatabaseBaseline::MARKER);
    }

    public function test_marker_down_refuses_before_any_database_access(): void
    {
        $marker = require dirname(__DIR__, 2).'/database/migration-markers/'.DatabaseBaseline::MARKER.'.php';
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('forward-only');
        $marker->down();
    }

    public function test_active_marker_is_separate_from_archived_history(): void
    {
        $root = dirname(__DIR__, 2);
        $marker = $root.'/database/migrations/'.DatabaseBaseline::MARKER.'.php';
        self::assertFileExists($marker);
        self::assertSame([
            DatabaseBaseline::MARKER.'.php',
            '2026_10_09_000001_remove_unused_lifecycle_downtime_columns.php',
            '2026_10_14_000001_normalize_asset_units_of_measure.php',
        ], array_map('basename', glob($root.'/database/migrations/*.php')));
        self::assertCount(51, glob($root.'/database/migrations-history/pre-baseline/*.php'));
        self::assertSame(hash_file('sha256', $root.'/database/migration-markers/'.DatabaseBaseline::MARKER.'.php'), hash_file('sha256', $marker));
    }
}
