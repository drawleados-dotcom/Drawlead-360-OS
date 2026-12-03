'use client';

import { UsersTable } from './users-table';

/** Users (platform Super Admin): every customer login with role, status and last login. */
export default function AdminUsersPage() {
  return <UsersTable full />;
}
