<?php

namespace App\Services;

use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

/** Read-only maintenance/disposal contract; never repairs or provisions schema. */
class MaintenanceDisposalSchemaPrerequisites
{
    public function assertMaintenance(): void
    {
        $this->assertTables(['asset_maintenance_log']);
    }

    public function assertDisposal(): void
    {
        $this->assertTables(['disposal', 'disposal_case', 'disposal_type']);
    }

    public function assertTechnician(): void
    {
        $this->assertTables(['user']);
    }

    private function assertTables(array $tables): void
    {
        try {
            // Reuse the frozen metadata verifier without changing the inventory contract.
            app(InventorySchemaPrerequisites::class)->assertTables($tables);
        } catch (HttpExceptionInterface $error) {
            if ($error->getStatusCode() !== 503) {
                throw $error;
            }
            abort(503, str_replace('Inventory deployment/schema mismatch',
                'Maintenance/disposal deployment/schema mismatch', $error->getMessage()));
        }
    }
}
