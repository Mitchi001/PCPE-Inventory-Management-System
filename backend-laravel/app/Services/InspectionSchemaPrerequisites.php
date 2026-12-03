<?php

namespace App\Services;

use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

/** Read-only inspection/registration contract; never repairs or provisions schema. */
class InspectionSchemaPrerequisites
{
    public function assertCore(): void
    {
        $this->assertTables(['condition_rate', 'asset', 'inspection_assignment', 'inspection_record', 'notification', 'location']);
    }

    public function assertDisposalCase(): void
    {
        $this->assertTables(['disposal_case']);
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
                'Inspection/registration deployment/schema mismatch', $error->getMessage()));
        }
    }
}
