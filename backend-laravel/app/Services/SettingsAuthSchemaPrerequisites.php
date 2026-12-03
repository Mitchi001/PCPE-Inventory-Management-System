<?php

namespace App\Services;

use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

/** Read-only settings, permission and scanner-token schema contract. Never provisions rows. */
class SettingsAuthSchemaPrerequisites
{
    public function assertSettings(): void
    {
        $this->assertTables(['system_settings']);
    }

    public function assertRolePermissions(): void
    {
        $this->assertTables(['user_type_feature_permission']);
    }

    public function assertUserPermissions(): void
    {
        $this->assertTables(['user_feature_permission']);
    }

    public function assertScannerTokens(): void
    {
        $this->assertTables(['scanner_api_token']);
    }

    public function assertAuthentication(): void
    {
        $this->assertTables(['scanner_api_token', 'user_type_feature_permission', 'user_feature_permission']);
    }

    protected function assertTables(array $tables): void
    {
        try {
            app(InventorySchemaPrerequisites::class)->assertTables($tables);
        } catch (HttpExceptionInterface $error) {
            if ($error->getStatusCode() !== 503) {
                throw $error;
            }
            abort(503, str_replace('Inventory deployment/schema mismatch',
                'Settings/permissions/scanner deployment/schema mismatch', $error->getMessage()));
        }
    }
}
