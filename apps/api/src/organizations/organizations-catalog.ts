/** Six common operations shared by chambers, associations, Givers Gain networks, non-profits and other member organizations. */
import { CatalogModule, area, date, email, money, num, phone, pick, schema, st, text } from '../consulting/os-catalog';
import { RecordSchema } from '../consulting/os-schema';
import { ORGANIZATIONS_CATEGORY } from './organizations-products';

const records = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({ key, name, icon, description, kind: 'RECORDS', categorySlug: ORGANIZATIONS_CATEGORY, isCommon: false, schema: s });

export const ORGANIZATIONS_CATALOG: CatalogModule[] = [
  records('org-members-contacts', 'Members & Contacts', 'UsersRound', 'Members, donors, sponsors, volunteers and partner contacts in one directory.', schema('MB', 'Member or contact', null, [st('Prospect', 'slate'), st('Active', 'emerald'), st('Lapsed', 'amber'), st('Inactive', 'slate', true)], [
    pick('member_type', 'Type', ['Member', 'Donor', 'Sponsor', 'Volunteer', 'Partner', 'Contact'], { req: true, col: true }), text('member_code', 'Member ID', { col: true }), text('full_name', 'Name', { col: true }), text('organisation', 'Business / organisation', { col: true }), text('business_category', 'Business category'), email('email', 'Email'), phone('phone', 'Phone'), text('city', 'City'), date('joined_date', 'Joined date'), area('notes', 'Notes'),
  ], 'none')),
  records('org-memberships-dues', 'Memberships & Dues', 'IdCard', 'Membership plans, fees, payments received and renewal dates.', schema('MS', 'Membership', 'Renewal date', [st('Active', 'emerald'), st('Renewal due', 'amber'), st('Overdue', 'red'), st('Lapsed', 'slate', true), st('Cancelled', 'red', true)], [
    text('membership_code', 'Membership ID', { col: true }), text('member_code', 'Member ID'), text('member_name', 'Member name', { col: true }), pick('plan', 'Plan', ['Individual', 'Corporate', 'Patron', 'Life', 'Student', 'Chapter seat'], { req: true, col: true }), money('fee', 'Annual fee'), money('amount_paid', 'Amount paid'), date('start_date', 'Start date'), date('renewal_date', 'Renewal date'), pick('payment_mode', 'Payment mode', ['UPI', 'Bank transfer', 'Cheque', 'Cash', 'Card']), area('notes', 'Notes'),
  ], 'none')),
  records('org-events-meetings', 'Events & Meetings', 'CalendarDays', 'Chapter meetings, networking events, AGMs, fundraisers and community outreach.', schema('EV', 'Event or meeting', 'Event date', [st('Planned', 'slate'), st('Registration open', 'blue'), st('Confirmed', 'violet'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
    pick('event_type', 'Event type', ['Chapter meeting', 'Networking', 'AGM / General body', 'Fundraiser', 'Seminar / Workshop', 'Community outreach', 'Committee meeting', 'Other'], { req: true, col: true }), text('event_code', 'Event ID', { col: true }), date('event_date', 'Event date'), text('start_time', 'Start time'), text('venue', 'Venue or meeting link', { col: true }), text('organiser', 'Organiser'), num('expected_attendees', 'Expected attendees'), num('actual_attendees', 'Actual attendees'), money('registration_fee', 'Registration fee'), area('notes', 'Agenda and notes'),
  ], 'none')),
  records('org-fundraising-contributions', 'Fundraising & Contributions', 'HandCoins', 'Donations, pledges, sponsorships, grants and referral business, linked to campaigns.', schema('FC', 'Contribution', 'Expected date', [st('Pledged', 'amber'), st('Pending', 'blue'), st('Received', 'emerald', true), st('Cancelled', 'red', true)], [
    pick('contribution_type', 'Type', ['Donation', 'Pledge', 'Sponsorship', 'Grant', 'Referral business', 'Membership contribution'], { req: true, col: true }), text('reference_code', 'Reference ID', { col: true }), text('contributor_name', 'Contributor', { col: true }), text('campaign_code', 'Campaign / program ID'), money('amount', 'Amount', { col: true }), date('contribution_date', 'Received date'), date('expected_date', 'Expected date'), pick('payment_mode', 'Payment mode', ['UPI', 'Bank transfer', 'Cheque', 'Cash', 'Card', 'In kind']), text('receipt_number', 'Receipt number'), area('notes', 'Notes'),
  ], 'none')),
  records('org-programs-campaigns', 'Programs & Campaigns', 'Target', 'Fundraising campaigns, community programs, committees and volunteer drives with goals.', schema('PG', 'Program or campaign', 'End date', [st('Planned', 'slate'), st('Active', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
    pick('program_type', 'Type', ['Campaign', 'Program', 'Committee', 'Project', 'Volunteer drive'], { req: true, col: true }), text('program_code', 'Program ID', { col: true }), text('lead', 'Lead / chair', { col: true }), date('start_date', 'Start date'), date('end_date', 'End date'), money('goal_amount', 'Fundraising goal'), num('volunteers', 'Volunteers'), num('beneficiaries', 'Beneficiaries / reach'), area('description', 'Objectives and outcomes'),
  ], 'none')),
  records('org-tasks-followups', 'Tasks & Follow-ups', 'ListChecks', 'Referral follow-ups, renewal reminders, donor thank-yous and event preparation.', schema('TK', 'Task', 'Due date', [st('Open', 'slate'), st('In progress', 'blue'), st('Waiting', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
    pick('task_type', 'Task type', ['Follow-up', 'Referral', 'Renewal reminder', 'Donor thank-you', 'Event preparation', 'Other'], { col: true }), text('task_code', 'Task ID', { col: true }), text('related_to', 'Related member / event / campaign'), pick('task_priority', 'Priority', ['Low', 'Normal', 'High', 'Urgent'], { col: true }), text('assigned_to', 'Assigned to'), date('task_due_date', 'Due date'), area('notes', 'Task notes'),
  ], 'none')),
];

export const ORGANIZATIONS_DEFAULT_OPERATIONS = ['dashboard', ...ORGANIZATIONS_CATALOG.map((m) => m.key)];

/** Which roles see each operation in a new configuration (Super Admin can change it per sub-category). */
const LEAD = ['owner', 'admin', 'organization-manager'];
export const ORGANIZATIONS_DEFAULT_ROLES: Record<string, string[]> = {
  'org-members-contacts': [...LEAD, 'membership-coordinator', 'fundraising-coordinator', 'event-coordinator'],
  'org-memberships-dues': [...LEAD, 'membership-coordinator'],
  'org-events-meetings': [...LEAD, 'membership-coordinator', 'fundraising-coordinator', 'event-coordinator'],
  'org-fundraising-contributions': [...LEAD, 'fundraising-coordinator'],
  'org-programs-campaigns': [...LEAD, 'fundraising-coordinator', 'event-coordinator'],
  'org-tasks-followups': [...LEAD, 'membership-coordinator', 'fundraising-coordinator', 'event-coordinator'],
};
