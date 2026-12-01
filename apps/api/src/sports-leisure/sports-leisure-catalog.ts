/** Shared Sports & Leisure operations, used by all five subcategories. */
import { CatalogModule, area, date, email, num, phone, pick, schema, st, text } from '../consulting/os-catalog';
import { RecordSchema } from '../consulting/os-schema';
import { SPORTS_LEISURE_CATEGORY } from './sports-leisure-products';

const records = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({
  key, name, icon, description, kind: 'RECORDS', categorySlug: SPORTS_LEISURE_CATEGORY, isCommon: false, schema: s,
});

const active = [st('Active', 'emerald'), st('Inactive', 'slate', true)];
const progress = [st('Planned', 'slate'), st('In progress', 'blue'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)];
const membership = [st('Active', 'emerald'), st('Expired', 'slate', true), st('Pending', 'amber'), st('On Hold', 'violet'), st('Cancelled', 'red', true)];

export const SPORTS_LEISURE_CATALOG: CatalogModule[] = [
  records('sl-memberships', 'Enquiries & Membership Management', 'UsersRound', 'Enquiries, member registrations, memberships, renewals and follow-ups.', schema('MB', 'Member or enquiry', 'Follow-up date', [...membership, st('New', 'blue'), st('Interested', 'sky'), st('Follow-up', 'amber'), st('Converted', 'emerald', true)], [
    pick('record_type', 'Record type', ['Member', 'Enquiry'], { col: true }), text('reference_id', 'Member / enquiry ID', { col: true }), text('full_name', 'Full name', { col: true }), email('email', 'Email'), phone('phone', 'Phone'), pick('subcategory', 'Subcategory', ['Golf', 'Martial Arts', 'Swimming', 'Yoga/Pilates/Qi-gong Trainer', 'Other']), text('program_code', 'Interested / enrolled program'), text('coach_code', 'Assigned coach'), pick('membership_type', 'Membership type', ['Monthly', 'Quarterly', 'Half-yearly', 'Annual', 'Trial']), date('registration_date', 'Registration date'), date('membership_start', 'Membership start'), date('membership_expiry', 'Membership expiry'), text('emergency_contact', 'Emergency contact'), text('attendance_history', 'Attendance history'), pick('participation_status', 'Participation status', ['Regular', 'Occasional', 'Not started', 'Paused']), pick('source', 'Enquiry source', ['Website', 'Referral', 'Social Media', 'Walk-in', 'Advertisement']), text('assigned_staff', 'Assigned staff'), area('notes', 'Notes'), text('converted_member_id', 'Converted member ID'), text('conversion_history', 'Conversion history'),
  ], 'none')),
  records('sl-programs', 'Programs & Course Management', 'GraduationCap', 'Sports programs, coaching packages, schedules, capacity and pricing.', schema('PR', 'Program', null, active, [
    text('program_code', 'Program code', { col: true }), text('subcategory', 'Subcategory', { col: true }), area('description', 'Description'), area('objectives', 'Objectives'), text('duration', 'Duration'), pick('training_level', 'Training level', ['Beginner', 'Intermediate', 'Advanced', 'All levels']), text('session_frequency', 'Session frequency'), num('capacity', 'Maximum participants'), text('coach_code', 'Assigned coach'), text('schedule', 'Program schedule'), num('price_inr', 'Price (INR)'),
  ], 'none')),
  records('sl-bookings', 'Booking & Scheduling Management', 'CalendarDays', 'Class bookings, reservations, training sessions and attendance.', schema('BK', 'Booking', 'Booking date', progress, [
    text('booking_id', 'Booking ID', { col: true }), text('member_id', 'Member ID', { col: true }), text('program_code', 'Program code'), text('coach_code', 'Coach code'), text('facility_id', 'Facility ID'), text('resource', 'Scheduling resource (coach code)'), date('booking_date', 'Booking date'), date('end_date', 'Booking end date'), text('start_time', 'Start time'), text('end_time', 'End time'), pick('attendance_status', 'Attendance status', ['Not marked', 'Present', 'Absent', 'Late', 'Excused']), text('cancellation_reason', 'Cancellation reason'),
  ], 'none')),
  records('sl-facilities', 'Facility & Equipment Management', 'Building2', 'Facilities, courts, pools, training areas, equipment, maintenance and allocations.', schema('RS', 'Facility or equipment', null, active, [
    text('resource_id', 'Resource ID', { col: true }), pick('resource_category', 'Resource category', ['Facility', 'Equipment'], { col: true }), text('subcategory', 'Subcategory'), text('location', 'Location'), num('capacity', 'Capacity'), pick('availability', 'Availability', ['Available', 'Booked', 'Unavailable', 'Maintenance']), pick('maintenance_status', 'Maintenance status', ['Current', 'Due', 'In progress', 'Overdue']), text('assigned_facility', 'Assigned facility'), pick('condition', 'Equipment condition', ['Excellent', 'Good', 'Fair', 'Needs repair', 'Not applicable']), date('last_maintenance', 'Last maintenance date'), text('allocation', 'Sample allocation'), area('maintenance_notes', 'Maintenance notes'),
  ], 'none')),
  records('sl-coaches', 'Coaches & Staff Management', 'UserCog', 'Coaches, instructors, trainers, staff availability and assignments.', schema('ST', 'Coach or staff member', null, active, [
    text('coach_code', 'Coach code', { col: true }), text('full_name', 'Full name', { col: true }), text('role', 'Role'), text('subcategory', 'Subcategory'), text('email', 'Fictional email'), text('phone', 'Fictional phone'), text('qualifications', 'Qualifications'), text('availability', 'Availability'), text('assigned_programs', 'Assigned programs'), text('sample_data', 'Sample data marker'),
  ], 'none')),
  records('sl-activities', 'Activities & Performance Tracking', 'Activity', 'Training activities, participation, attendance, progress and evaluations.', schema('AT', 'Activity', 'Activity date', progress, [
    text('activity_id', 'Activity ID', { col: true }), text('member_id', 'Member ID', { col: true }), text('program_code', 'Program code'), text('coach_code', 'Coach code'), text('activity_type', 'Activity type'), date('activity_date', 'Activity date'), pick('attendance', 'Attendance', ['Present', 'Absent', 'Late', 'Excused']), num('duration_minutes', 'Duration (minutes)'), text('performance_score', 'Performance score'), area('progress_notes', 'Progress notes'), text('evaluation', 'Coach evaluation'),
  ], 'none')),
];

export const SPORTS_LEISURE_DEFAULT_OPERATIONS = ['dashboard', ...SPORTS_LEISURE_CATALOG.map((m) => m.key)];
