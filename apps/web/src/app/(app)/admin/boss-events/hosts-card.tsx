'use client';

import { useEffect, useState } from 'react';
import { Lock, LockOpen, Users } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, EventHosts } from '@/lib/events';
import { Button, Card, Input } from '@/components/ui';

/** Host management: names for numbers 1-10. Locking saves them; unlock to edit again. */
export function HostsCard() {
  const [names, setNames] = useState<string[] | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function apply(h: EventHosts) {
    setNames(h.hosts.map((x) => x.name));
    setLocked(h.locked);
  }

  useEffect(() => {
    apiGlobal<EventHosts>(`${EVENT_API}/hosts`)
      .then(apply)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load the hosts'));
  }, []);

  async function toggleLock() {
    setBusy(true);
    setError(null);
    try {
      apply(
        await apiGlobal<EventHosts>(`${EVENT_API}/hosts`, {
          method: 'PUT',
          body: locked ? { locked: false } : { locked: true, names },
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the hosts');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <Users className="h-4 w-4" /> Host management
      </h3>
      <p className="mt-1 text-xs text-slate-500">
        The registration popup asks for the host&apos;s number. A number without a name is not offered.
      </p>
      {names && (
        <form
          className="mt-4 max-w-2xl"
          onSubmit={(e) => {
            e.preventDefault();
            void toggleLock();
          }}
        >
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {names.map((name, i) => (
              <label key={i} className="flex items-center gap-3">
                <span className="w-6 text-right text-sm font-semibold tabular-nums text-slate-700">{i + 1}</span>
                <Input
                  aria-label={`Host ${i + 1} name`}
                  placeholder="Name"
                  maxLength={60}
                  disabled={locked || busy}
                  value={name}
                  onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
                />
              </label>
            ))}
          </div>
          <Button type="submit" className="mt-4" variant={locked ? 'secondary' : 'primary'} disabled={busy}>
            {locked ? <LockOpen className="mr-1.5 h-4 w-4" /> : <Lock className="mr-1.5 h-4 w-4" />}
            {locked ? 'Unlock to edit' : 'Save and lock'}
          </Button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </Card>
  );
}
