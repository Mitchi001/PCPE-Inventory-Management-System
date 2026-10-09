# Current physical relationship catalog

148 declared foreign keys; exact names and direction (child → parent). Cardinalities describe constraints, not minimum workflow participation.

| FK name | Child / referencing columns | Parent / referenced columns | Parents per child | Children per parent | ON UPDATE | ON DELETE |
| --- | --- | --- | --- | --- | --- | --- |
| fk_acc_doc_issued_by_user | accountability_document.(issued_by_user_id) | user.(user_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_acc_doc_issued_to_user | accountability_document.(issued_to_user_id) | user.(user_id) | 1 | 0..many | RESTRICT | RESTRICT |
| fk_article_classification | article.(classification_id) | classification.(classification_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| asset_ibfk_2 | asset.(location_id) | location.(location_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| asset_ibfk_3 | asset.(status_id) | status.(status_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| asset_ibfk_4 | asset.(office_id) | office.(office_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| asset_ibfk_6 | asset.(supplier_id) | supplier.(supplier_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| asset_ibfk_7 | asset.(condition_rate_id) | condition_rate.(condition_rate_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_asset_article | asset.(article_id) | article.(article_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_asset_batch | asset.(asset_batch_id) | asset_batch.(asset_batch_id) | 0..1 | 0..many | CASCADE | SET NULL |
| fk_asset_classification_direct | asset.(classification_id) | classification.(classification_id) | 0..1 | 0..many | CASCADE | SET NULL |
| fk_final_34290ffef64e3ff3077d | asset.(unit_of_measure_id) | unit_of_measure.(unit_of_measure_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_3eb8366409e3eb107044 | asset.(fund_source) | fund_source.(fund_code) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_875cafd7987d2b2a905a | asset.(registration_requested_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_964c209a193b4eda800b | asset.(registration_inspection_assignment_id) | inspection_assignment.(inspection_assignment_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_asset_batch_article | asset_batch.(article_id) | article.(article_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_asset_batch_classification_direct | asset_batch.(classification_id) | classification.(classification_id) | 0..1 | 0..many | CASCADE | SET NULL |
| fk_asset_batch_delivery | asset_batch.(delivery_id) | delivery.(delivery_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_7953f47cd948ddc05f0b | asset_batch.(fund_source) | fund_source.(fund_code) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_b9aa84aef2258c2c33f9 | asset_batch.(unit_of_measure_id) | unit_of_measure.(unit_of_measure_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_asset_component_asset | asset_component.(asset_id) | asset.(asset_id) | 1 | 0..many | RESTRICT | CASCADE |
| fk_final_60350e50043090f263da | asset_disposal_plan.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_a5f2a77d2a917d409d91 | asset_disposal_plan.(recorded_by) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_a16a46d011ffde68d312 | asset_lifecycle_review.(inspection_assignment_id) | inspection_assignment.(inspection_assignment_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_cf94ed1ac34fa92d84a3 | asset_lifecycle_review.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_d587db41df406e4bbc7f | asset_lifecycle_review.(disposal_case_id) | disposal_case.(disposal_case_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_d755e44a11675048d85e | asset_lifecycle_review.(reviewed_by) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_aml_requested_by_user | asset_maintenance_log.(requested_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | SET NULL |
| fk_asset_maintenance_log_technician_user | asset_maintenance_log.(technician_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | SET NULL |
| fk_final_1b1a85ae78074fada909 | asset_maintenance_log.(resulting_condition_rate_id) | condition_rate.(condition_rate_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_3228d51bb9e06c8d4b6a | asset_maintenance_log.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_878dc413c658d4b39a06 | asset_maintenance_log.(completed_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_218c56d754b30c2f5e57 | asset_return.(issuance_id) | issuance.(issuance_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_aef7e65b4e0e81ff5d75 | asset_return.(accountability_document_id) | accountability_document.(accountability_document_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_c5d0e474e35e0a06819a | asset_return.(approved_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_c66ec08a89ed0d31b25c | asset_return.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_dbb24df4b0679c9735f1 | asset_return.(maintenance_log_id) | asset_maintenance_log.(maintenance_log_id) | 1 | 0..1 | CASCADE | RESTRICT |
| fk_final_e5b426ea4ea223eda3ce | asset_return.(inspection_assignment_id) | inspection_assignment.(inspection_assignment_id) | 0..1 | 0..1 | CASCADE | RESTRICT |
| fk_final_eaf14730dcb8c50c260a | asset_return.(received_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| asset_transfer_logs_ibfk_1 | asset_transfer_logs.(asset_id) | asset.(asset_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_final_0d85ea9fdb3e21790789 | asset_transfer_logs.(transfer_from) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_5193e42782e4425fe6fc | asset_transfer_logs.(approved_by) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_5a13f59edc7fff3e77f3 | asset_transfer_logs.(transfer_to) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_6be7ba90536b07f56193 | asset_transfer_request.(proposed_recipient_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_7a1b696ee2f7d3f485bb | asset_transfer_request.(reviewed_by) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_7c2c0d7318306bd51127 | asset_transfer_request.(requested_by) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_b0a23e0b4ecdb7d85f7b | asset_transfer_request.(current_issuance_id) | issuance.(issuance_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_b253421084f0a25660ce | asset_transfer_request.(completed_transfer_id) | asset_transfer_logs.(asset_transfer_logs_id) | 0..1 | 0..1 | CASCADE | RESTRICT |
| fk_final_b292d72bb64460bb3495 | asset_transfer_request.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_c687fca27f9c5983b739 | asset_transfer_request.(open_asset_id) | asset.(asset_id) | 0..1 | 0..1 | CASCADE | RESTRICT |
| fk_final_ccffbcc2601a7e22f5c3 | asset_transfer_request.(completed_document_id) | accountability_document.(accountability_document_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_ec3f34e5de2ecb9139d3 | asset_transfer_request.(legacy_maintenance_log_id) | asset_maintenance_log.(maintenance_log_id) | 0..1 | 0..1 | CASCADE | RESTRICT |
| audit_trail_ibfk_1 | audit_trail.(user_id) | user.(user_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_delivery_supplier | delivery.(supplier_id) | supplier.(supplier_id) | 0..1 | 0..many | CASCADE | SET NULL |
| fk_dept_head | department.(department_head) | user.(user_id) | 0..1 | 0..many | RESTRICT | SET NULL |
| fk_final_371d60cbf8a932c27c37 | disposal.(asset_id) | asset.(asset_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_5c88197a25896bc3d973 | disposal.(inventory_count_id) | inventory_count.(inventory_count_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_6f24934a5978eb611c25 | disposal.(disposal_type_id) | disposal_type.(disposal_type_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_eae5070540fee2deee7a | disposal.(finalized_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_1d0f2610985e3ad56727 | disposal_case.(finalized_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_3518bcafa26865080869 | disposal_case.(recommended_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_4ee9cfd92487df2c7ae1 | disposal_case.(disposal_id) | disposal.(disposal_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_67a7dd5b86ba502128fb | disposal_case.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_cf13d068ba103a45e605 | disposal_case.(reviewed_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_0720cbf89f97ad97d050 | inspection_assignment.(delivery_id) | delivery.(delivery_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_44420747c6eabde528ba | inspection_assignment.(assigned_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_5455712d6b02069a1659 | inspection_assignment.(inventory_count_id) | inventory_count.(inventory_count_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_56c7bf1b69ac53a93d85 | inspection_assignment.(clarification_requested_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_57ef47bd1d766dd36e2b | inspection_assignment.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_cc245de99144d0f098b1 | inspection_assignment.(assigned_to_user_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_f8ebc6c5d70351e66312 | inspection_assignment.(supplier_id) | supplier.(supplier_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_14ffc56e245a806adddf | inspection_record.(inspector_user_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_6bdd4d3c84466d6789fe | inspection_record.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_c8d7247960f91a5df8d8 | inspection_record.(inspection_assignment_id) | inspection_assignment.(inspection_assignment_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_fd798de344948f3a2fc0 | inspection_record.(observed_condition_rate_id) | condition_rate.(condition_rate_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_260f425ed10146160484 | inventory_count.(asset_id) | asset.(asset_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_2c960a4bf542f4519947 | inventory_count.(inventory_count_session_id) | inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_a35eb2f94038eb6f3f3b | inventory_count.(discrepancy_verified_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_c42c16d239589d4949f6 | inventory_count.(inventory_session_helper_id) | inventory_session_helper.(inventory_session_helper_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_d47d05b4c2da47fb5317 | inventory_count.(disposal_verified_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_e9f77980b554700d3b46 | inventory_count.(condition_verified_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_ic_condition | inventory_count.(observed_condition_rate_id) | condition_rate.(condition_rate_id) | 0..1 | 0..many | RESTRICT | SET NULL |
| fk_ic_location | inventory_count.(scanned_location_id) | location.(location_id) | 0..1 | 0..many | RESTRICT | SET NULL |
| fk_ic_user | inventory_count.(scanned_by_user_id) | user.(user_id) | 0..1 | 0..many | RESTRICT | SET NULL |
| fk_final_08928bf484935ad99b8e | inventory_count_session.(started_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_5e75ef144d53bd7f3d86 | inventory_count_session.(assigned_clerk_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_819b091e87cb7d03fcda | inventory_count_session.(assigned_inspector_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_d671954ef9b9a600788e | inventory_count_session.(status_id) | status.(status_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_d89d3071305ecdbb8dec | inventory_count_session.(parent_inventory_session_id) | inventory_count_session.(inventory_count_session_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_e15ab7b5abcfc239361f | inventory_count_session.(created_by_user_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_2b953881d3240a90b59a | inventory_helper_invitation.(inventory_count_session_id) | inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_4a99c8b6b4b4106d7188 | inventory_helper_invitation.(created_by_user_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_961ed854f5234263afad | inventory_helper_invitation.(office_id) | office.(office_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_c7d50385e716f012000c | inventory_helper_invitation.(inventory_session_helper_id) | inventory_session_helper.(inventory_session_helper_id) | 0..1 | 0..1 | CASCADE | RESTRICT |
| fk_final_444aacd2fc7e647f6587 | inventory_helper_scope_member.(inventory_session_helper_id) | inventory_session_helper.(inventory_session_helper_id) | 1 | 0..1 | CASCADE | RESTRICT |
| fk_final_801fefc9aa06d4d0c251 | inventory_helper_scope_member.(invitation_id) | inventory_helper_invitation.(id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_334d22c1a21c1df42d33 | inventory_helper_session_scope.(invitation_id) | inventory_helper_invitation.(id) | 1 | 0..1 | CASCADE | RESTRICT |
| fk_final_8bac09b9a57b5a1f6ff0 | inventory_helper_session_scope.(scope_session_id) | inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_6e3c7269d202176a34bf | inventory_physical_verification.(recorded_by_user_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_72317657c7d9b97927fb | inventory_physical_verification.(observed_condition_rate_id) | condition_rate.(condition_rate_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_7b2195187c9efb968da3 | inventory_physical_verification.(inventory_count_session_id) | inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_ed76338fd8a1bfc5c06f | inventory_physical_verification.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_4feab55199e7745ea55b | inventory_report_snapshots.(inventory_count_session_id) | inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_bdc3f47cebed4271efaa | inventory_report_snapshots.(created_by_user_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| inventory_rescan_inventory_count_id_foreign | inventory_rescan.(inventory_count_id) | inventory_count.(inventory_count_id) | 1 | 0..many | RESTRICT | RESTRICT |
| inventory_rescan_open_inventory_count_id_foreign | inventory_rescan.(open_inventory_count_id) | inventory_count.(inventory_count_id) | 0..1 | 0..1 | RESTRICT | RESTRICT |
| inventory_rescan_reviewed_by_user_id_foreign | inventory_rescan.(reviewed_by_user_id) | user.(user_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| inventory_rescan_submitted_by_user_id_foreign | inventory_rescan.(submitted_by_user_id) | user.(user_id) | 1 | 0..many | RESTRICT | RESTRICT |
| fk_final_2a3cae88f90c3a6c4ae6 | inventory_session_clerk.(inventory_count_session_id) | inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_53714beb66c93c8ba092 | inventory_session_clerk.(user_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_9eaa784b630aad9c4060 | inventory_session_helper.(inventory_count_session_id) | inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_4b051714fc170545303d | inventory_user_session_join.(user_id) | user.(user_id) | 1 | 0..1 | CASCADE | CASCADE |
| fk_final_ab7fbd2138e5912921bf | inventory_user_session_join.(inventory_count_session_id) | inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE | CASCADE |
| fk_final_778ef62158af44b1cc0e | inventory_year_count.(inventory_count_session_id) | inventory_count_session.(inventory_count_session_id) | 0..1 | 0..1 | CASCADE | RESTRICT |
| fk_final_175a82f8937bdcad1d33 | issuance.(return_requested_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_2d9c0022d6250b7f5d46 | issuance.(inspected_by_user_id) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_issuance_acc_doc | issuance.(accountability_document_id) | accountability_document.(accountability_document_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_issuance_issued_condition | issuance.(issued_condition_rate_id) | condition_rate.(condition_rate_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_issuance_returned_condition | issuance.(returned_condition_rate_id) | condition_rate.(condition_rate_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_issuance_status | issuance.(status_id) | status.(status_id) | 1 | 0..many | RESTRICT | RESTRICT |
| fk_trans_type | issuance.(transaction_type_id) | transaction_type.(transaction_type_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| issuance_ibfk_2 | issuance.(asset_id) | asset.(asset_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_final_5daa9d9e2e5088c14c06 | issuance_form_snapshots.(accountability_document_id) | accountability_document.(accountability_document_id) | 1 | 0..1 | CASCADE | RESTRICT |
| fk_final_24c3580bf2af2a05da5e | lifecycle_notification.(user_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_cfed99666c8c8a6ed08f | lifecycle_notification.(asset_id) | asset.(asset_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_61feaf19ae51741cf084 | lifecycle_rule_version.(created_by) | user.(user_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_location_office | location.(office_id) | office.(office_id) | 0..1 | 0..many | RESTRICT | SET NULL |
| fk_notif_user | notification.(user_id) | user.(user_id) | 1 | 0..many | RESTRICT | RESTRICT |
| fk_office_department | office.(department_id) | department.(department_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_office_head | office.(head_of_office) | user.(user_id) | 0..1 | 0..many | RESTRICT | SET NULL |
| fk_final_3dfde4e8f684e97c1b17 | replacement_rule_latest.(condition_rate_id) | condition_rate.(condition_rate_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_final_4e62a88072d71e54a7d5 | replacement_rule_latest.(status_id) | status.(status_id) | 0..1 | 0..many | CASCADE | RESTRICT |
| fk_rrl_asset | replacement_rule_latest.(asset_id) | asset.(asset_id) | 1 | 0..1 | RESTRICT | CASCADE |
| fk_final_dbe0d93f63d8c52ab5f8 | report_inspection_assignment.(inspection_assignment_id) | inspection_assignment.(inspection_assignment_id) | 1 | 0..1 | CASCADE | RESTRICT |
| fk_final_ea0c65df0bd1f71570f3 | report_inspection_assignment.(report_id) | shared_unserviceable_reports.(id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_7ee501301a30c03ffee4 | return_receipts.(maintenance_log_id) | asset_maintenance_log.(maintenance_log_id) | 1 | 0..1 | CASCADE | RESTRICT |
| fk_final_8dc78abde09ee8de1f10 | return_receipts.(asset_return_id) | asset_return.(asset_return_id) | 1 | 0..1 | CASCADE | RESTRICT |
| fk_final_5f6d3f175375d1478836 | scanner_api_token.(user_id) | user.(user_id) | 1 | 0..many | CASCADE | CASCADE |
| fk_final_e381b1070affc50428e4 | shared_unserviceable_reports.(created_by) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_b508870e10fe373a4637 | shared_unserviceable_report_versions.(report_id) | shared_unserviceable_reports.(id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_eb90eecf1ee0ccc8fbe2 | shared_unserviceable_report_versions.(actor_id) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_final_dfcedde82004649490bb | unserviceable_reports.(created_by) | user.(user_id) | 1 | 0..many | CASCADE | RESTRICT |
| fk_user_department | user.(department_id) | department.(department_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_user_status | user.(status_id) | status.(status_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| user_ibfk_1 | user.(user_type_id) | user_type.(user_type_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| user_ibfk_2 | user.(office_id) | office.(office_id) | 0..1 | 0..many | RESTRICT | RESTRICT |
| fk_final_f89f52f91fb7f6d93b9f | user_feature_permission.(user_id) | user.(user_id) | 1 | 0..many | CASCADE | CASCADE |
| fk_final_e1e8051b6b8d4b5f6085 | user_type_feature_permission.(user_type_id) | user_type.(user_type_id) | 1 | 0..many | CASCADE | CASCADE |
