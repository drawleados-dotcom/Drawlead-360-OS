'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiGlobal, tokens, activeBusiness } from '@/lib/api';
import { SessionResponse, secondsSince } from '@/lib/types';
import { Button, Input, Label, PasswordInput } from '@/components/ui';
import { IndustryPicker } from '@/components/industry-picker';
import { Car, Cpu, Sparkles, HardHat, HeartPulse, Building2, Megaphone, Sprout, Store, Truck, GraduationCap } from 'lucide-react';
import { PRODUCTS, isAdvertising, isAgriculture, isConstruction, isHealth, isRealEstate, isRetail, isTransport, isAutomotive, isPropertyServices, isTech, activeProduct, isTraining } from '@/lib/products';

/** Workspace sign-up form shared by /register and the /Landingpage landing page. */
export function RegisterForm({ footer }: { footer?: React.ReactNode } = {}) {
  const router = useRouter();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    accountName: '',
    businessName: '',
  });
  const [industryKey, setIndustryKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Build-time stat: starts when the person first clicks into the form.
  const startedAt = useRef<number | null>(null);

  function update(key: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiGlobal<SessionResponse>('/auth/register', {
        method: 'POST',
        body: {
          ...form,
          businessName: form.businessName || undefined,
          industryKey: industryKey || undefined,
          buildSeconds: startedAt.current ? secondsSince(startedAt.current) : undefined,
        },
        auth: false,
      });
      tokens.set(res.accessToken, res.refreshToken);
      if (res.defaultBusinessId) activeBusiness.set(res.defaultBusinessId);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="text-2xl font-bold text-slate-900">Create a Workspace</h2>

      <form
        onSubmit={onSubmit}
        onFocus={() => {
          startedAt.current ??= Date.now();
        }}
        className="mt-6 space-y-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="firstName">First Name</Label>
            <Input id="firstName" required value={form.firstName} onChange={update('firstName')} />
          </div>
          <div>
            <Label htmlFor="lastName">Last Name</Label>
            <Input id="lastName" required value={form.lastName} onChange={update('lastName')} />
          </div>
        </div>
        <div>
          <Label htmlFor="email">Work Email</Label>
          <Input id="email" type="email" required value={form.email} onChange={update('email')} />
        </div>
        <div>
          <Label htmlFor="phone">Phone Number</Label>
          <Input
            id="phone"
            type="tel"
            required
            autoComplete="tel"
            inputMode="tel"
            pattern="\+?[0-9][0-9\s\-]{6,19}"
            title="Digits only, optionally starting with + (e.g. +91 98765 43210)"
            value={form.phone}
            onChange={update('phone')}
            placeholder="+91 98765 43210"
          />
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            required
            minLength={8}
            value={form.password}
            onChange={update('password')}
            placeholder="At least 8 characters"
          />
        </div>
        <div>
          <Label htmlFor="accountName">Account / Organization Name</Label>
          <Input id="accountName" required value={form.accountName} onChange={update('accountName')} />
        </div>
        <div>
          <Label htmlFor="businessName">First Business (Optional)</Label>
          <Input
            id="businessName"
            value={form.businessName}
            onChange={update('businessName')}
            placeholder="e.g. Acme Clinic"
          />
        </div>
        <div>
          <Label>Industry</Label>
          <IndustryPicker value={industryKey} onChange={setIndustryKey} />
          {isConstruction(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">
              <HardHat className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS.construction.name}</b> will be activated: sites &amp; milestones, materials,
                crew attendance, budgets, client billing and a client portal.
              </span>
            </div>
          ) : isHealth(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
              <HeartPulse className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS.health.name}</b> will be activated: patients, appointments, encrypted medical records,
                prescriptions, lab, pharmacy, wards &amp; beds and a patient portal.
              </span>
            </div>
          ) : isRealEstate(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
              <Building2 className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS['real-estate'].name}</b> will be activated: property listings, enquiries, site visits,
                sales &amp; rental bookings, payment schedules, agent commissions and a client portal.
              </span>
            </div>
          ) : isAdvertising(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-pink-200 bg-pink-50 px-3 py-2 text-xs text-pink-800">
              <Megaphone className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS.advertising.name}</b> will be activated: client CRM, campaigns &amp; budgets, social media
                calendar, creative approvals, task board, ROI reports and a client portal.
              </span>
            </div>
          ) : isAgriculture(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <Sprout className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS.agriculture.name}</b> will be activated: farm &amp; field map, crop plans by season, field
                activities with inputs, harvest &amp; produce sales, 7-day weather advice and a buyer portal.
              </span>
            </div>
          ) : isRetail(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <Store className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS.retail.name}</b> will be activated: products &amp; stock for every store, POS, WhatsApp Business orders,
                one order book for every sales channel, suppliers, deliveries, returns and loyalty.
              </span>
            </div>
          ) : isTech(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              <Cpu className="h-4 w-4 shrink-0" />
              <span>
                <b>{activeProduct(industryKey)?.name}</b> will be activated: CRM, leads, projects and tasks, employees, teams,
                attendance and timesheets, billing, expenses, customer subscriptions and reports.
              </span>
            </div>
          ) : isPropertyServices(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-800">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS['property-services'].name}</b> will be activated: service requests, quotes your customers accept online,
                a team schedule, on-site checklists, billing and a customer portal.
              </span>
            </div>
          ) : isAutomotive(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-800">
              <Car className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS.automotive.name}</b> will be activated: customers &amp; their cars and bikes, service bookings,
                job cards with estimate approval, spare parts stock, billing and a customer portal.
              </span>
            </div>
          ) : isTraining(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-800">
              <GraduationCap className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS.training.name}</b> will be activated: enquiries &amp; admissions, courses and batches, class and coaching
                calendar with attendance, learning progress, assessments &amp; certificates, and fees.
              </span>
            </div>
          ) : isTransport(industryKey) ? (
            <div className="mt-2 flex gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
              <Truck className="h-4 w-4 shrink-0" />
              <span>
                <b>{PRODUCTS.transport.name}</b> will be activated: shipments with tracking links, fleet &amp; drivers, trips with
                live GPS, proof of delivery, warehouses, freight bookings, billing and a client portal.
              </span>
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-400">
              Configures your 360° dashboard for your line of business.
            </p>
          )}
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        )}

        <Button type="submit" disabled={loading} className="w-full">
          {loading ? 'Creating…' : 'Create Workspace'}
        </Button>
      </form>

      {footer ?? (
        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link href="/Landingpage#signin" className="font-medium text-brand-600 hover:underline">
            Sign in
          </Link>
        </p>
      )}
    </div>
  );
}
