/** Shared employment activity operation modules; each subcategory is configured independently. */
import { CatalogModule, area, date, email, num, phone, pick, schema, st, text } from '../consulting/os-catalog';
import { RecordSchema } from '../consulting/os-schema';
import { EMPLOYMENT_ACTIVITIES_CATEGORY } from './employment-activities-products';

const records = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({ key, name, icon, description, kind: 'RECORDS', categorySlug: EMPLOYMENT_ACTIVITIES_CATEGORY, isCommon: false, schema: s });

export const EMPLOYMENT_ACTIVITIES_CATALOG: CatalogModule[] = [
  records('ea-clients-contacts', 'Clients & Contacts', 'Contact', 'Client organisations, contact people and communication details.', schema('CL', 'Client or contact', null, [st('Active', 'emerald'), st('On hold', 'amber'), st('Inactive', 'slate', true)], [
    pick('record_type', 'Record type', ['Client', 'Contact'], { req: true, col: true }), text('client_code', 'Client ID', { col: true }), text('company_name', 'Organisation', { col: true }), text('contact_name', 'Contact name', { col: true }), text('role', 'Contact role'), email('email', 'Email'), phone('phone', 'Phone'), text('website', 'Website'), area('notes', 'Notes'),
  ], 'none')),
  records('ea-services-assignments', 'Services & Assignments', 'Handshake', 'Services delivered to clients, assigned resources and delivery status.', schema('SV', 'Service or assignment', 'Due date', [st('Proposed', 'slate'), st('Active', 'blue'), st('In progress', 'violet'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
    pick('record_type', 'Record type', ['Service', 'Assignment'], { req: true, col: true }), text('reference_code', 'Service / assignment ID', { col: true }), text('client_code', 'Client ID'), text('client_name', 'Client name', { col: true }), text('service_name', 'Service', { col: true }), text('assigned_to', 'Assigned to'), date('start_date', 'Start date'), date('service_due_date', 'Due date'), area('scope', 'Scope and assignment details'),
  ], 'none')),
  records('ea-projects-activities', 'Projects & Activities', 'FolderKanban', 'Project plans, work activities, owners, milestones and progress.', schema('PJ', 'Project or activity', 'Target date', [st('Planned', 'slate'), st('In progress', 'blue'), st('In review', 'violet'), st('Completed', 'emerald', true), st('On hold', 'amber'), st('Cancelled', 'red', true)], [
    pick('record_type', 'Record type', ['Project', 'Activity'], { req: true, col: true }), text('reference_code', 'Project / activity ID', { col: true }), text('client_code', 'Client ID'), text('project_name', 'Project or activity', { col: true }), text('lead', 'Project lead'), date('start_date', 'Start date'), date('target_date', 'Target date'), num('progress', 'Progress (%)'), area('description', 'Description and outcomes'),
  ], 'none')),
  records('ea-calendar-scheduling', 'Calendar & Scheduling', 'CalendarDays', 'Client meetings, assignments, milestones and other scheduled work.', schema('CA', 'Calendar event', 'Start date', [st('Scheduled', 'blue'), st('Confirmed', 'violet'), st('Completed', 'emerald', true), st('Cancelled', 'red', true), st('Rescheduled', 'amber')], [
    text('event_code', 'Event ID', { col: true }), text('event_type', 'Event type', { col: true }), text('client_code', 'Client ID'), text('title', 'Event title', { col: true }), date('start_date', 'Start date'), text('start_time', 'Start time'), date('end_date', 'End date'), text('end_time', 'End time'), text('assigned_to', 'Assigned to'), text('location', 'Location or meeting link'), area('notes', 'Notes'),
  ], 'none')),
  records('ea-tasks-followups', 'Tasks & Follow-ups', 'ListChecks', 'Action items, client follow-ups, due dates, priority and ownership.', schema('TK', 'Task', 'Due date', [st('Open', 'slate'), st('In progress', 'blue'), st('Waiting', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
    text('task_code', 'Task ID', { col: true }), text('client_code', 'Client ID'), text('related_record', 'Related project / candidate / vacancy'), text('task_title', 'Task', { col: true }), pick('task_priority', 'Priority', ['Low', 'Normal', 'High', 'Urgent']), text('assigned_to', 'Assigned to'), date('task_due_date', 'Due date'), date('follow_up_date', 'Follow-up date'), area('notes', 'Task notes'),
  ], 'none')),
  records('ea-documents-records', 'Documents & Records', 'FileText', 'Employment documents, client records, expiry dates and review status.', schema('DC', 'Document or record', 'Review date', [st('Draft', 'slate'), st('Under review', 'violet'), st('Current', 'emerald'), st('Expired', 'amber'), st('Archived', 'slate', true)], [
    text('document_code', 'Document ID', { col: true }), text('client_code', 'Client ID'), text('related_record', 'Related candidate / vacancy / project'), text('document_name', 'Document name', { col: true }), text('document_type', 'Document type'), date('issued_date', 'Issued date'), date('expiry_date', 'Expiry date'), date('review_date', 'Review date'), text('file_reference', 'File reference'), area('notes', 'Notes'),
  ], 'none')),
  records('ea-candidates-applicants', 'Candidate & Applicant Management', 'UsersRound', 'Candidate profiles, applications, skills and recruitment progress.', schema('CN', 'Candidate or application', 'Next follow-up', [st('New', 'slate'), st('Screening', 'blue'), st('Shortlisted', 'violet'), st('Interview', 'amber'), st('Offer', 'sky'), st('Placed', 'emerald', true), st('Withdrawn', 'red', true), st('Rejected', 'slate', true)], [
    pick('record_type', 'Record type', ['Candidate', 'Application'], { req: true, col: true }), text('candidate_code', 'Candidate ID', { col: true }), text('candidate_name', 'Candidate name', { col: true }), email('email', 'Email'), phone('phone', 'Phone'), text('job_code', 'Vacancy ID'), text('job_title', 'Job title'), text('skills', 'Skills'), num('experience_years', 'Experience (years)'), date('applied_date', 'Applied date'), date('next_follow_up', 'Next follow-up'), area('profile_notes', 'Profile and application notes'),
  ], 'none')),
  records('ea-jobs-vacancies', 'Job & Vacancy Management', 'Briefcase', 'Client vacancies, job requirements, locations and hiring progress.', schema('JB', 'Job or vacancy', 'Close date', [st('Draft', 'slate'), st('Open', 'blue'), st('On hold', 'amber'), st('Filled', 'emerald', true), st('Closed', 'slate', true), st('Cancelled', 'red', true)], [
    text('job_code', 'Vacancy ID', { col: true }), text('client_code', 'Client ID'), text('client_name', 'Client name', { col: true }), text('job_title', 'Job title', { col: true }), text('department', 'Department'), text('location', 'Location'), pick('employment_type', 'Employment type', ['Full time', 'Part time', 'Contract', 'Temporary', 'Other']), num('openings', 'Open positions'), date('opened_date', 'Opened date'), date('close_date', 'Close date'), area('requirements', 'Role requirements'),
  ], 'none')),
  records('ea-interviews-assessments', 'Interviews & Assessments', 'ClipboardCheck', 'Interview scheduling, interviewer assignments and recorded assessment feedback.', schema('IN', 'Interview or assessment', 'Interview date', [st('Scheduled', 'blue'), st('Confirmed', 'violet'), st('Completed', 'emerald', true), st('Rescheduled', 'amber'), st('Cancelled', 'red', true), st('No show', 'slate', true)], [
    text('interview_code', 'Interview ID', { col: true }), text('candidate_code', 'Candidate ID'), text('candidate_name', 'Candidate name', { col: true }), text('job_code', 'Vacancy ID'), text('job_title', 'Job title'), date('interview_date', 'Interview date'), text('interview_time', 'Interview time'), text('interviewer', 'Interviewer'), pick('assessment_result', 'Assessment result', ['Pending', 'Strong fit', 'Possible fit', 'Not suitable']), num('score', 'Assessment score'), area('feedback', 'Interview notes and assessment feedback'),
  ], 'none')),
];

export const EMPLOYMENT_ACTIVITIES_DEFAULT_OPERATIONS = ['dashboard', ...EMPLOYMENT_ACTIVITIES_CATALOG.map((m) => m.key)];

/** Which roles see each operation in a new configuration (Super Admin can change it per sub-category). */
const LEAD = ['owner', 'admin', 'employment-manager'];
export const EMPLOYMENT_ACTIVITIES_DEFAULT_ROLES: Record<string, string[]> = {
  'ea-clients-contacts': [...LEAD, 'recruiter', 'hr-consultant', 'employment-coordinator'],
  'ea-services-assignments': [...LEAD, 'hr-consultant', 'employment-coordinator'],
  'ea-projects-activities': [...LEAD, 'hr-consultant', 'employment-coordinator'],
  'ea-calendar-scheduling': [...LEAD, 'recruiter', 'hr-consultant', 'employment-coordinator'],
  'ea-tasks-followups': [...LEAD, 'recruiter', 'hr-consultant', 'employment-coordinator'],
  'ea-documents-records': [...LEAD, 'recruiter', 'hr-consultant', 'employment-coordinator'],
  'ea-candidates-applicants': [...LEAD, 'recruiter', 'hr-consultant'],
  'ea-jobs-vacancies': [...LEAD, 'recruiter', 'hr-consultant'],
  'ea-interviews-assessments': [...LEAD, 'recruiter', 'hr-consultant', 'employment-coordinator'],
};
