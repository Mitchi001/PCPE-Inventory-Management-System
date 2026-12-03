<?php

// Explicit references reviewed against the application. Polymorphic IDs and JSON
// snapshot contents intentionally are not foreign keys. History uses RESTRICT.
$groups = [
    'asset' => ['unit_of_measure_id' => 'unit_of_measure.unit_of_measure_id', 'registration_requested_by_user_id' => 'user.user_id', 'fund_source' => 'fund_source.fund_code'],
    'asset_batch' => ['unit_of_measure_id' => 'unit_of_measure.unit_of_measure_id', 'fund_source' => 'fund_source.fund_code'],
    'asset_disposal_plan' => ['asset_id' => 'asset.asset_id', 'recorded_by' => 'user.user_id'],
    'asset_lifecycle_review' => ['asset_id' => 'asset.asset_id', 'reviewed_by' => 'user.user_id', 'inspection_assignment_id' => 'inspection_assignment.inspection_assignment_id', 'disposal_case_id' => 'disposal_case.disposal_case_id'],
    'asset_maintenance_log' => ['asset_id' => 'asset.asset_id', 'resulting_condition_rate_id' => 'condition_rate.condition_rate_id', 'completed_by_user_id' => 'user.user_id'],
    'asset_return' => ['maintenance_log_id' => 'asset_maintenance_log.maintenance_log_id', 'asset_id' => 'asset.asset_id', 'issuance_id' => 'issuance.issuance_id', 'accountability_document_id' => 'accountability_document.accountability_document_id', 'approved_by_user_id' => 'user.user_id', 'received_by_user_id' => 'user.user_id', 'inspection_assignment_id' => 'inspection_assignment.inspection_assignment_id'],
    'asset_transfer_logs' => ['transfer_from' => 'user.user_id', 'transfer_to' => 'user.user_id', 'approved_by' => 'user.user_id'],
    'asset_transfer_request' => ['asset_id' => 'asset.asset_id', 'requested_by' => 'user.user_id', 'current_issuance_id' => 'issuance.issuance_id', 'proposed_recipient_id' => 'user.user_id', 'open_asset_id' => 'asset.asset_id', 'reviewed_by' => 'user.user_id', 'completed_transfer_id' => 'asset_transfer_logs.asset_transfer_logs_id', 'completed_document_id' => 'accountability_document.accountability_document_id', 'legacy_maintenance_log_id' => 'asset_maintenance_log.maintenance_log_id'],
    'disposal' => ['asset_id' => 'asset.asset_id', 'disposal_type_id' => 'disposal_type.disposal_type_id', 'inventory_count_id' => 'inventory_count.inventory_count_id', 'finalized_by_user_id' => 'user.user_id'],
    'disposal_case' => ['asset_id' => 'asset.asset_id', 'recommended_by_user_id' => 'user.user_id', 'reviewed_by_user_id' => 'user.user_id', 'finalized_by_user_id' => 'user.user_id', 'disposal_id' => 'disposal.disposal_id'],
    'inspection_assignment' => ['inventory_count_id' => 'inventory_count.inventory_count_id', 'delivery_id' => 'delivery.delivery_id', 'supplier_id' => 'supplier.supplier_id', 'asset_id' => 'asset.asset_id', 'assigned_to_user_id' => 'user.user_id', 'assigned_by_user_id' => 'user.user_id', 'clarification_requested_by_user_id' => 'user.user_id'],
    'inspection_record' => ['asset_id' => 'asset.asset_id', 'inspector_user_id' => 'user.user_id', 'inspection_assignment_id' => 'inspection_assignment.inspection_assignment_id', 'observed_condition_rate_id' => 'condition_rate.condition_rate_id', 'observed_location_id' => 'location.location_id'],
    'inventory_count' => ['asset_id' => 'asset.asset_id', 'inventory_count_session_id' => 'inventory_count_session.inventory_count_session_id', 'inventory_session_helper_id' => 'inventory_session_helper.inventory_session_helper_id', 'discrepancy_verified_by_user_id' => 'user.user_id', 'condition_verified_by_user_id' => 'user.user_id', 'disposal_verified_by_user_id' => 'user.user_id'],
    'inventory_count_session' => ['status_id' => 'status.status_id', 'started_by_user_id' => 'user.user_id', 'created_by_user_id' => 'user.user_id', 'assigned_clerk_user_id' => 'user.user_id', 'assigned_inspector_user_id' => 'user.user_id', 'parent_inventory_session_id' => 'inventory_count_session.inventory_count_session_id', 'department_id' => 'department.department_id'],
    'inventory_session_office' => ['inventory_count_session_id' => 'inventory_count_session.inventory_count_session_id', 'office_id' => 'office.office_id'],
    'inventory_helper_invitation' => ['inventory_count_session_id' => 'inventory_count_session.inventory_count_session_id', 'office_id' => 'office.office_id', 'created_by_user_id' => 'user.user_id', 'inventory_session_helper_id' => 'inventory_session_helper.inventory_session_helper_id'],
    'inventory_helper_scope_member' => ['inventory_session_helper_id' => 'inventory_session_helper.inventory_session_helper_id', 'invitation_id' => 'inventory_helper_invitation.id'],
    'inventory_helper_session_scope' => ['invitation_id' => 'inventory_helper_invitation.id', 'scope_session_id' => 'inventory_count_session.inventory_count_session_id'],
    'inventory_physical_verification' => ['inventory_count_session_id' => 'inventory_count_session.inventory_count_session_id', 'asset_id' => 'asset.asset_id', 'observed_condition_rate_id' => 'condition_rate.condition_rate_id', 'recorded_by_user_id' => 'user.user_id'],
    'inventory_report_snapshots' => ['inventory_count_session_id' => 'inventory_count_session.inventory_count_session_id', 'created_by_user_id' => 'user.user_id'],
    'inventory_session_helper' => ['inventory_count_session_id' => 'inventory_count_session.inventory_count_session_id'],
    'inventory_user_session_join' => ['user_id' => 'user.user_id', 'inventory_count_session_id' => 'inventory_count_session.inventory_count_session_id'],
    'inventory_year_count' => ['inventory_count_session_id' => 'inventory_count_session.inventory_count_session_id'],
    'issuance' => ['return_requested_by_user_id' => 'user.user_id', 'inspected_by_user_id' => 'user.user_id'],
    'issuance_form_snapshots' => ['accountability_document_id' => 'accountability_document.accountability_document_id'],
    'lifecycle_notification' => ['asset_id' => 'asset.asset_id', 'user_id' => 'user.user_id'],
    'lifecycle_rule_version' => ['created_by' => 'user.user_id'],
    'asset_lifecycle_assessment' => ['condition_rate_id' => 'condition_rate.condition_rate_id', 'status_id' => 'status.status_id'],
    'report_inspection_assignment' => ['report_id' => 'unserviceable_reports.id', 'inspection_assignment_id' => 'inspection_assignment.inspection_assignment_id'],
    'return_receipts' => ['asset_return_id' => 'asset_return.asset_return_id', 'maintenance_log_id' => 'asset_maintenance_log.maintenance_log_id'],
    'scanner_api_token' => ['user_id' => 'user.user_id'],
    'unserviceable_reports' => ['created_by' => 'user.user_id'],
    'unserviceable_report_versions' => ['report_id' => 'unserviceable_reports.id', 'actor_id' => 'user.user_id'],
    'user_feature_permission' => ['user_id' => 'user.user_id'],
    'user_type_feature_permission' => ['user_type_id' => 'user_type.user_type_id'],
];

$relationships = [];
foreach ($groups as $table => $columns) {
    foreach ($columns as $column => $target) {
        [$parent, $key] = explode('.', $target);
        $relationships[] = [
            'table' => $table, 'column' => $column, 'parent' => $parent, 'key' => $key,
            // Only disposable access state is removed with its owner.
            'delete' => in_array($table, ['scanner_api_token', 'user_feature_permission', 'user_type_feature_permission', 'inventory_user_session_join'], true) ? 'CASCADE' : 'RESTRICT',
            'update' => 'CASCADE',
        ];
    }
}

return $relationships;
