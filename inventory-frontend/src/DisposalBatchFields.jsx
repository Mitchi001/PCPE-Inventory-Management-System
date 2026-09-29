export default function DisposalBatchFields({ name, onNameChange, confirmed, onConfirm, disabled = false }) {
  return <div className="disposal-batch-controls">
    <div className="unserviceable-fields"><label>Disposal batch name<input aria-label="Disposal batch name" maxLength={160} disabled={disabled} value={name || ''} placeholder="e.g. September 2026 equipment disposal" onChange={event => onNameChange(event.target.value)} /></label></div>
    <p>Use one report for assets covered by the same activity, accountable officer, station, and fund. PPE and semi-expendable property use separate forms. Different disposal methods can appear on separate rows.</p>
    <label className="disposal-batch-confirm"><input type="checkbox" disabled={disabled} checked={Boolean(confirmed)} onChange={event => onConfirm(event.target.checked)} />I confirm that every selected asset belongs to this batch and is covered by the accountable officer, station, inspection activity, and signatories on this report.</label>
  </div>;
}
