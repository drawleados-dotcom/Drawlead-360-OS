import { redirect } from 'next/navigation';

/**
 * app.drawlead.com/ opens the Super Admin sign-in (already signed-in admins
 * go straight on to /admin). The "Build Your Business Overview" page now
 * lives only at /event/boss-2026.
 */
export default function IndexPage() {
  redirect('/superadmin');
}
