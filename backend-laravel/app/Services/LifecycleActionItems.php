<?php

namespace App\Services;

class LifecycleActionItems
{
    // These tasks explain current findings; they do not change ratings or approve a workflow.
    public static function forAsset(array $asset): array
    {
        $items = [];
        if (($asset['assessment_status'] ?? '') === 'needs_validation') {
            $items[] = ['id' => 'validate', 'title' => 'Validate incomplete asset records', 'detail' => implode('; ', $asset['validation_issues'] ?? []), 'owner' => 'Property Custodian'];
        }
        if (!empty($asset['confirmed_missing'])) {
            $items[] = ['id' => 'missing', 'title' => 'Follow up committee-confirmed absence', 'detail' => 'Contact the accountable person and check transfer and return records. A Not Found finding does not automatically declare permanent loss.', 'owner' => 'Property Custodian'];
        } elseif (!empty($asset['physical_count_overdue'])) {
            $items[] = ['id' => 'verification', 'title' => 'Arrange committee physical verification', 'detail' => 'Coordinate with the assigned Clerk and Inventory Committee. A technical inspection does not complete committee physical verification.', 'owner' => 'Property Custodian / Inventory Committee'];
        }
        $alerts = array_values(array_filter($asset['accountability_alerts'] ?? [], fn ($label) => !in_array($label, ['Physical verification is overdue', 'Committee-confirmed absence requires accountability follow-up'], true)));
        if ($alerts) $items[] = ['id' => 'reconcile', 'title' => 'Reconcile accountability and verification findings', 'detail' => implode('; ', $alerts), 'owner' => 'Property Custodian'];
        if (isset($asset['custody']) && !in_array($asset['custody']['location_assignment_type'] ?? '', ['fixed', 'mobile'], true)) {
            $items[] = ['id' => 'location_type', 'title' => "Set the asset's location use", 'detail' => 'Open Assets, edit this asset, and choose Single location or Multiple locations.', 'owner' => 'Property Custodian'];
        }
        if (!empty($asset['condition_review_recommended'])) {
            $items[] = ['id' => 'condition', 'title' => 'Review whether the recorded condition is still current', 'detail' => 'The record says New after the useful-life benchmark has been reached. Check the latest inspection evidence before updating the condition; age alone does not establish deterioration.', 'owner' => 'Property Custodian / Inspector'];
        }
        return $items;
    }
}
