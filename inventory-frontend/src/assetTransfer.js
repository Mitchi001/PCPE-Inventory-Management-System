export const personName = person => [person?.first_name, person?.last_name].filter(Boolean).join(' ') || 'Name not recorded';

export function transferPhotoUrl(photo, apiUrl) {
  const filename = String(photo?.asset_image || '').trim();
  if (filename && apiUrl.startsWith('/')) {
    return `/PCPE-Inventory-Management-System/uploads/asset_images/${encodeURIComponent(filename)}`;
  }
  return String(photo?.asset_image_url || '').trim();
}

export function transferRecipients(users, currentUserId, search = '') {
  const query = search.trim().toLocaleLowerCase();
  return users.filter(user => String(user.user_id) !== String(currentUserId)
    && (user.status_id == null || Number(user.status_id) === 16)
    && (user.user_type_id == null || Number(user.user_type_id) === 3)
    && [personName(user), `${user.last_name || ''}, ${user.first_name || ''}`, user.office_name, user.position]
      .join(' ').toLocaleLowerCase().includes(query));
}

export function transferErrors(asset, recipient, reference, reason) {
  const errors = {};
  if (!['ICS', 'PAR'].includes(asset.reference_type)) errors.reference = 'Document type unavailable. Refresh the issuance list before transferring.';
  if (!recipient || String(recipient.user_id) === String(asset.user_id)) errors.recipient = 'Choose a different active accountable person.';
  if (!reference.trim()) errors.reference = 'Enter or generate the new accountability reference number.';
  else if (reference.trim() === String(asset.accountability_reference_number || '').trim()) errors.reference = 'Use a new reference number for the recipient.';
  if (!reason.trim()) errors.reason = 'Enter the reason for this transfer.';
  return errors;
}

export function transferPayload(asset, recipient, reference, reason, handover) {
  if (Object.keys(transferErrors(asset, recipient, reference, reason)).length || !handover) {
    throw new Error('Review the transfer details and confirm physical handover before completing.');
  }
  return {
    action: 'transfer', asset_id: asset.asset_id, current_issuance_id: asset.issuance_id,
    new_user_id: recipient.user_id, reference_type: asset.reference_type,
    accountability_reference_number_transfer: reference.trim(), remarks: reason.trim(), handover_confirmed: true,
  };
}
