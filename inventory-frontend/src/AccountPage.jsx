import { useContext } from 'react';
import { PageAccountContext } from './pageAccountContext';

// Retained pages keep their work state, but only the visible page owns account controls.
export default function AccountPage({ active, children }) {
  const account = useContext(PageAccountContext);
  return <div style={{ display: active ? 'block' : 'none' }}>
    <PageAccountContext.Provider value={active ? account : null}>{children}</PageAccountContext.Provider>
  </div>;
}
