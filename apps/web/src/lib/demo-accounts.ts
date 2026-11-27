/**
 * Seeded demo logins (see apps/api/prisma/seed*.ts), matched to industries by
 * category slug. Industries without an entry get a plain sign-in form.
 */
export interface DemoAccount {
  email: string;
  password: string;
  businessName: string;
}

const DEMO_PASSWORD = 'Demo123!';

const BY_CATEGORY: Record<string, DemoAccount> = {
  'health-and-wellness': {
    email: 'healthcare@drawlead.os',
    password: DEMO_PASSWORD,
    businessName: 'Sunrise Clinic',
  },
  construction: {
    email: 'construction@drawlead.os',
    password: DEMO_PASSWORD,
    businessName: 'Apex Builders',
  },
};

export function demoAccountFor(categorySlug: string | undefined): DemoAccount | undefined {
  return categorySlug ? BY_CATEGORY[categorySlug] : undefined;
}
