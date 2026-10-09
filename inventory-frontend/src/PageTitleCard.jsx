import PageAccountControls from './PageAccountControls';
import { useContext } from 'react';
import { PageAccountContext } from './pageAccountContext';

export default function PageTitleCard({ children, className = '', ...props }) {
  const account = useContext(PageAccountContext);
  return <div {...props} className={`${className} account-page-heading`}>
    <div className="account-page-heading-body">{children}</div>
    {account && <PageAccountControls key={account.page} />}
  </div>;
}
