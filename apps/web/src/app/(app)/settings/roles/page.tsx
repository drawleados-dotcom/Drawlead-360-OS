'use client';

import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Role } from '@/lib/types';
import { Card, Badge } from '@/components/ui';
import { PageHeader } from '@/components/page-header';

export default function RolesPage() {
  const { activeBusinessId } = useSession();
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<Role[]>('/rbac/roles')
      .then((r) => {
        setRoles(r);
        setForbidden(false);
      })
      .catch(() => setForbidden(true))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & permissions"
        subtitle="Access roles configured for this business."
      />

      {forbidden ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          You don’t have permission to view roles.
        </Card>
      ) : loading ? (
        <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.map((role) => (
            <Card key={role.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                    <Shield className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">{role.name}</div>
                    <div className="text-xs text-slate-500">
                      {role._count?.memberships ?? 0} member(s)
                    </div>
                  </div>
                </div>
                <Badge>{role.permissions.length} permissions</Badge>
              </div>
              {role.description && (
                <p className="mt-3 text-sm text-slate-500">{role.description}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {role.permissions.slice(0, 8).map((p) => (
                  <span
                    key={p.permission.key}
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                  >
                    {p.permission.key}
                  </span>
                ))}
                {role.permissions.length > 8 && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                    +{role.permissions.length - 8} more
                  </span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
