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
    label: 'Disposal Evaluation',
    subtitle: 'For beyond repair assets',
    icon: 'fas fa-recycle',
    maintenanceType: 'Disposal Evaluation Request',
    descriptionLabel: 'Disposal Evaluation Reason',
    descriptionPlaceholder: 'Explain why this beyond repair asset should be evaluated for disposal...'
  },
  transfer: {
    label: 'Transfer',
    subtitle: 'Re-assign to user',
    icon: 'fas fa-exchange-alt',
    maintenanceType: 'Transfer Request',
    descriptionLabel: 'Transfer Reason',
    descriptionPlaceholder: 'Explain why the asset needs to be transferred...'
  }
};

