import type { Metadata } from 'next';
import SignInPage from '../sign-in/page';

export const metadata: Metadata = {
  title: 'Sign in — Drawlead 360 OS',
  robots: { index: false, follow: false },
};

/**
 * Old address of the customer sign-in page, kept so existing links still work.
 * Links point to /sign-in: browsers that opened /login while it was a permanent
 * redirect to the main page keep replaying that saved redirect for this URL.
 */
export default SignInPage;
