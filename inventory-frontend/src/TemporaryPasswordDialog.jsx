import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './TemporaryPasswordDialog.css';

export default function TemporaryPasswordDialog({ credentials, onClose }) {
  const dialog = useRef(null);
  const passwordInput = useRef(null);
  const titleId = useId();
  const usernameId = useId();
  const passwordId = useId();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const hasPassword = typeof credentials.password === 'string' && credentials.password.trim().length > 0;

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  const copyPassword = async () => {
    setCopyError('');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(credentials.password);
      setCopied(true);
    } catch {
      passwordInput.current?.focus();
      passwordInput.current?.select();
      setCopyError('Automatic copying is unavailable. The password is selected; copy it manually.');
    }
  };

  return createPortal(<dialog ref={dialog} className="temporary-password-dialog" aria-labelledby={titleId}
    onCancel={event => event.preventDefault()}>
    <header><h3 id={titleId}>{hasPassword ? 'Save temporary password' : 'Temporary password unavailable'}</h3></header>
    <div className="temporary-password-body">
      <p>{credentials.operation === 'created' ? 'The account was created with a new temporary password.' : 'The password was reset. This new temporary password replaces the previous password.'}</p>
      <label htmlFor={usernameId}>Username</label>
      <input id={usernameId} type="text" value={credentials.username} readOnly autoComplete="off" />
      {hasPassword ? <>
        <label htmlFor={passwordId}>Temporary password</label>
        <input ref={passwordInput} id={passwordId} type="text" value={credentials.password} readOnly autoComplete="off" spellCheck={false} onFocus={event => event.target.select()} />
        <p>Save this password before closing. Use it with the username above to sign in. You can then change it in your profile.</p>
        <p>The account list shows whether the user has changed their password. An existing password cannot be displayed again; resetting generates a new one.</p>
        <button type="button" className="btn btn-blue" onClick={copyPassword}>Copy password</button>
        <p className="temporary-password-feedback" role="status">{copyError || (copied ? 'Password copied.' : '')}</p>
      </> : <p role="alert">The server did not return the generated password. Refresh the application to load the current version, then reset this account's password again. There is no fixed default password.</p>}
    </div>
    <footer><button type="button" className="btn btn-green" onClick={onClose}>{hasPassword ? 'I saved the password' : 'Close'}</button></footer>
  </dialog>, document.body);
}
