/** Employment Activities OS category and product naming. */
export const EMPLOYMENT_ACTIVITIES_CATEGORY = 'employment-activities';
export const EMPLOYMENT_ACTIVITIES_CATEGORY_NAME = 'Employment Activities';

const NAMES: Record<string, string> = {
  'administrative-services': 'Administrative Services OS',
  'employment-agency': 'Employment Agency OS',
  'employment-law-consultant': 'Employment Law Consultant OS',
  'employment-of-foreign-workers': 'Employment of Foreign Workers OS',
  'human-resources': 'Human Resources OS',
  recruiter: 'Recruiter OS',
  'virtual-assistant': 'Virtual Assistant OS',
  other: 'Other Employment Activities OS',
};

export function employmentActivitiesProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Employment Activities OS';
}
