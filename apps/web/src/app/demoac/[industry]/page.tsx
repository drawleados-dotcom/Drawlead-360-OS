'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { industryByKey } from '@/lib/industries';
import { demoAccountFor } from '@/lib/demo-accounts';
import { LoginForm } from '@/components/login-form';

export default function DemoIndustryLoginPage() {
  const { industry: key } = useParams<{ industry: string }>();
  const industry = industryByKey(decodeURIComponent(key));
  const demo = demoAccountFor(industry?.categorySlug);

  return (
    <div className="flex min-h-screen">
      <div className="hidden flex-1 flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <Link href="/demoac" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold">
            D
          </div>
          <span className="text-lg font-semibold">Drawlead OS</span>
        </Link>
        <div className="max-w-md">
          <p className="text-sm font-medium uppercase tracking-wide text-brand-300">
            {industry?.category ?? 'Demo account'}
          </p>
          <h1 className="mt-2 text-3xl font-bold leading-tight">
            {industry ? industry.subIndustry : 'Industry not found'}
          </h1>
          <p className="mt-4 text-slate-300">
            Sales, Marketing, Operations, Finance, HR and Management — one connected operating
            system, configured for {industry ? industry.label : 'your industry'}.
          </p>
          {demo && (
            <div className="mt-8 rounded-lg bg-slate-800 p-4 text-sm text-slate-300">
              Demo workspace: <span className="font-semibold text-white">{demo.businessName}</span>
            </div>
          )}
        </div>
        <p className="text-xs text-slate-500">
          © {new Date().getFullYear()} Drawlead. All rights reserved.
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Link
            href="/demoac"
            className="mb-8 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"
          >
            <ArrowLeft className="h-4 w-4" /> All industries
          </Link>

          {industry ? (
            <LoginForm
              title="Welcome back"
              subtitle={`Sign in to your ${industry.subIndustry} workspace.`}
              defaultEmail={demo?.email}
              defaultPassword={demo?.password}
              footer={
                <p className="mt-6 text-center text-sm text-slate-500">
                  {demo ? 'Demo credentials are filled in. ' : 'New to Drawlead OS? '}
                  <Link href="/register" className="font-medium text-brand-600 hover:underline">
                    Create an account
                  </Link>
                </p>
              }
            />
          ) : (
            <p className="text-sm text-slate-500">
              We couldn’t find that industry.{' '}
              <Link href="/demoac" className="font-medium text-brand-600 hover:underline">
                Browse all industries
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
