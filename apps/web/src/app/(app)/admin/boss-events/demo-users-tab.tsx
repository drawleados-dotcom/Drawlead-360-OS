'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, EventSchedule } from '@/lib/events';
import { Button, Card, Input, Label, Modal } from '@/components/ui';
import { RegistrationsTab } from './registrations-tab';

/** The go-live schedule, and the test registrations made before it. */
export function DemoUsersTab() {
  const [schedule, setSchedule] = useState<EventSchedule | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    apiGlobal<EventSchedule>(`${EVENT_API}/schedule`)
      .then((s) => {
        setSchedule(s);
        setLoadError(false);
      })
      .catch(() => setLoadError(true));
  }, []);

  // Re-read now and then, so the status switches by itself at the go-live time.
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  const demoMode = !!schedule?.demoMode;

  function openModal() {
    setValue(demoMode && schedule?.goLiveAt ? toLocalInput(new Date(schedule.goLiveAt)) : tomorrowAtTen());
    setError(null);
    setOpen(true);
  }

  async function save(goLiveAt: string | null) {
    setSaving(true);
    setError(null);
    try {
      setSchedule(await apiGlobal<EventSchedule>(`${EVENT_API}/schedule`, { method: 'PUT', body: { goLiveAt } }));
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the schedule');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="text-sm">
          <p className="font-semibold text-slate-900">{statusTitle(schedule, loadError)}</p>
          {schedule && (
            <p className="mt-0.5 text-xs text-slate-500">
              {demoMode
                ? 'New registrations are saved here until then, and go to Registrations after it.'
                : 'New registrations go to Registrations. Schedule a go-live time to test with demo users first.'}
            </p>
          )}
        </div>
        <Button onClick={openModal} disabled={!schedule}>
          <CalendarClock className="mr-1.5 h-4 w-4" /> Schedule
        </Button>
      </Card>

      <RegistrationsTab demo />

      <Modal
        open={open}
        onClose={() => !saving && setOpen(false)}
        title="Schedule go-live"
        footer={
          <>
            {demoMode && (
              <Button variant="danger" onClick={() => void save(null)} disabled={saving}>
                Cancel schedule (go live now)
              </Button>
            )}
            <Button onClick={() => void save(new Date(value).toISOString())} disabled={saving || !value}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          <div>
            <Label htmlFor="go-live-at">Date and time</Label>
            <Input id="go-live-at" type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
          <p>Before this time, new registrations are demo users. From this time on, they are real.</p>
          {error && <p className="text-red-600">{error}</p>}
        </div>
      </Modal>
    </div>
  );
}

function statusTitle(schedule: EventSchedule | null, failed: boolean): string {
  if (!schedule) return failed ? 'Could not load the schedule' : 'Loading…';
  if (!schedule.demoMode || !schedule.goLiveAt) return 'Live: registrations are real';
  const at = new Date(schedule.goLiveAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return `Demo mode: goes live ${at}`;
}

/** A Date as the local "YYYY-MM-DDTHH:mm" a datetime-local input takes. */
function toLocalInput(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function tomorrowAtTen(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return toLocalInput(d);
}
