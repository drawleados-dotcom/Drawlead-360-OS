'use client';

import AdminUsersPage from '../users/page';

/** BOSS Events (platform Super Admin): the user data table. */
export default function BossEventPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-extrabold text-slate-900">BOSS Events</h1>
      <AdminUsersPage />
    </div>
  );
}
