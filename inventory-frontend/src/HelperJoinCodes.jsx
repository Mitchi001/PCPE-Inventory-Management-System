import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

function JoinCode({ invitation }) {
  const [image, setImage] = useState('');
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(invitation.qr_code, { width: 280, margin: 4 }).then(url => { if (active) setImage(url); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [invitation.qr_code, attempt]);
  return <article><h4>{invitation.helper_name}</h4><p>{invitation.office_name}</p>{image ? <><img src={image} width="280" height="280" alt={`Join QR for ${invitation.helper_name}`} /><p><a href={image} download={`helper-${invitation.invitation_id}.png`}>Download Join QR</a></p></> : error ? <button type="button" onClick={() => { setError(false); setAttempt(value => value + 1); }}>Retry QR display</button> : <p>Preparing QR...</p>}</article>;
}
export default function HelperJoinCodes({ invitations }) {
  return <div className="helper-join-codes">{invitations.map(invitation => <JoinCode key={invitation.invitation_id} invitation={invitation} />)}</div>;
}
