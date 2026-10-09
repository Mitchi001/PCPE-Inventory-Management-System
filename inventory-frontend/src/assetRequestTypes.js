export const REQUEST_TYPE_META = {
  repair: {
    label: 'Repair',
    subtitle: 'Report a malfunction',
    icon: 'fas fa-wrench',
    maintenanceType: 'Repair',
    descriptionLabel: 'Issue Description',
    descriptionPlaceholder: 'Describe what is wrong with the asset...'
  },
  return: {
    label: 'Return',
    subtitle: 'Return to PSO',
    icon: 'fas fa-arrow-left',
    maintenanceType: 'Return Request',
    descriptionLabel: 'Return Reason',
    descriptionPlaceholder: 'Explain why you are returning this asset...'
  },
  disposal_evaluation: {
    label: 'Report Unserviceable',
    requestTitle: 'Unserviceable Report',
    subtitle: 'Request inspection and review',
    icon: 'fas fa-exclamation-triangle',
    // Preserve the existing inspection/review route and compatibility with request history.
    maintenanceType: 'Disposal Evaluation Request',
    descriptionLabel: 'Describe the asset’s problem',
    descriptionPlaceholder: 'Describe the damage or fault and why the asset can no longer be used.'
  },
  transfer: {
    label: 'Transfer',
    subtitle: 'Re-assign to user',
    icon: 'fas fa-exchange-alt',
    descriptionLabel: 'Transfer Reason',
    descriptionPlaceholder: 'Explain why the asset needs to be transferred...'
  }
};

