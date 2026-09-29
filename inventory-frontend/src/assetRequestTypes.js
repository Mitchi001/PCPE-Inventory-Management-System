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
    label: 'Disposal Assessment',
    subtitle: 'Request inspection and review',
    icon: 'fas fa-recycle',
    maintenanceType: 'Disposal Evaluation Request',
    descriptionLabel: 'Disposal Assessment Reason',
    descriptionPlaceholder: 'Explain why this asset needs disposal assessment (e.g. severe damage or no longer usable)...'
  },
  transfer: {
    label: 'Transfer',
    subtitle: 'Re-assign to user',
    icon: 'fas fa-exchange-alt',
    descriptionLabel: 'Transfer Reason',
    descriptionPlaceholder: 'Explain why the asset needs to be transferred...'
  }
};

