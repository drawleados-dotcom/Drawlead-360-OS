'use client';

// Small cached dropdown sources shared by department forms.
import { useApiData } from '@/components/kit';
import { useSession } from './session';

export interface Option { id: string; label: string }

export function useProjectOptions() {
  const { hasPermission } = useSession();
  const { data } = useApiData<{ id: string; code: string; name: string; status: string; customer: { id: string } | null }[]>(
    hasPermission('operations.project.read') || hasPermission('finance.budget.read') ? '/operations/projects' : null,
  );
  return (data ?? [])
    .filter((p) => p.status !== 'CANCELLED')
    .map((p) => ({ id: p.id, label: `${p.code} · ${p.name}`, customerId: p.customer?.id ?? null }));
}

export function useCustomerOptions() {
  const { hasPermission } = useSession();
  const { data, reload } = useApiData<{ id: string; name: string }[]>(
    hasPermission('sales.customer.read') ? '/sales/customers' : null,
  );
  return { options: (data ?? []).map((c) => ({ id: c.id, label: c.name })), reload };
}

export function usePeopleOptions() {
  const { data } = useApiData<{ id: string; firstName: string; lastName: string }[]>('/operations/people');
  return (data ?? []).map((u) => ({ id: u.id, label: `${u.firstName} ${u.lastName}` }));
}
