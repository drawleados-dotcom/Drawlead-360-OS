'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button } from '@/components/ui';

/**
 * Red Logout button in the bottom-right corner of every OS page. Not in Super
 * Admin (its sidebar has Sign out), nor when an event screen shows the OS in a frame.
 */
export function LogoutButton() {
  const { logout } = useSession();
  const pathname = usePathname();
  const [leaving, setLeaving] = useState(false);
  if (pathname === '/admin' || pathname.startsWith('/admin/') || window.self !== window.top) return null;

  return (
    <Button
      variant="danger"
      disabled={leaving}
      onClick={() => {
        setLeaving(true);
        void logout();
      }}
      className="fixed bottom-4 right-4 z-20 shadow-lg md:right-6 print:hidden"
    >
      <LogOut className="h-4 w-4" /> {leaving ? 'Logging out…' : 'Logout'}
    </Button>
  );
}
