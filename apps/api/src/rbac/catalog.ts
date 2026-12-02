/**
 * Permission catalog + system role templates — the single source used by the
 * seed (prisma/seed.ts) to create/sync roles.
 *
 * key: "<area>.<resource>.<action>"
 */
import { Department } from '@prisma/client';

export type Perm = { key: string; department: Department; description: string };

export const PERMISSIONS: Perm[] = [
  // Platform / administration
  { key: 'platform.account.manage', department: 'PLATFORM', description: 'Manage account & billing' },
  { key: 'platform.business.manage', department: 'PLATFORM', description: 'Create / edit businesses' },
  { key: 'platform.branch.manage', department: 'PLATFORM', description: 'Create / edit branches' },
  { key: 'platform.member.manage', department: 'PLATFORM', description: 'Invite / manage members' },
  { key: 'platform.role.manage', department: 'PLATFORM', description: 'Manage roles & permissions' },
  { key: 'platform.audit.read', department: 'PLATFORM', description: 'Read audit logs' },
  { key: 'platform.settings.manage', department: 'PLATFORM', description: 'Manage business settings' },
  { key: 'portal.view', department: 'PLATFORM', description: 'Client portal: view own projects / deals, invoices & payments' },

  // Sales
  { key: 'sales.dashboard.view', department: 'SALES', description: 'View sales dashboard' },
  { key: 'sales.lead.read', department: 'SALES', description: 'View leads' },
  { key: 'sales.lead.create', department: 'SALES', description: 'Create leads' },
  { key: 'sales.lead.update', department: 'SALES', description: 'Edit leads' },
  { key: 'sales.lead.delete', department: 'SALES', description: 'Delete leads' },
  { key: 'sales.customer.read', department: 'SALES', description: 'View customers' },
  { key: 'sales.customer.manage', department: 'SALES', description: 'Manage customers' },
  { key: 'sales.source.manage', department: 'SALES', description: 'Manage lead sources' },

  // Marketing
  { key: 'marketing.dashboard.view', department: 'MARKETING', description: 'View marketing dashboard' },
  { key: 'marketing.campaign.read', department: 'MARKETING', description: 'View campaigns' },
  { key: 'marketing.campaign.manage', department: 'MARKETING', description: 'Manage campaigns' },
  { key: 'website.view', department: 'MARKETING', description: 'View website, blog & store' },
  { key: 'website.manage', department: 'MARKETING', description: 'Manage website, blog & store' },

  // Operations
  { key: 'operations.dashboard.view', department: 'OPERATIONS', description: 'View operations dashboard' },
  { key: 'operations.project.read', department: 'OPERATIONS', description: 'View projects / sites' },
  { key: 'operations.project.manage', department: 'OPERATIONS', description: 'Manage projects, milestones & progress' },
  { key: 'operations.task.read', department: 'OPERATIONS', description: 'View tasks' },
  { key: 'operations.task.manage', department: 'OPERATIONS', description: 'Manage tasks' },
  { key: 'operations.inventory.read', department: 'OPERATIONS', description: 'View inventory / materials' },
  { key: 'operations.inventory.manage', department: 'OPERATIONS', description: 'Manage items & record stock in/out' },

  // Finance
  { key: 'finance.dashboard.view', department: 'FINANCE', description: 'View finance dashboard' },
  { key: 'finance.invoice.read', department: 'FINANCE', description: 'View invoices' },
  { key: 'finance.invoice.manage', department: 'FINANCE', description: 'Manage invoices' },
  { key: 'finance.payment.read', department: 'FINANCE', description: 'View payments' },
  { key: 'finance.payment.manage', department: 'FINANCE', description: 'Record payments' },
  { key: 'finance.expense.read', department: 'FINANCE', description: 'View expenses' },
  { key: 'finance.expense.manage', department: 'FINANCE', description: 'Record expenses' },
  { key: 'finance.budget.read', department: 'FINANCE', description: 'View budgets' },
  { key: 'finance.budget.manage', department: 'FINANCE', description: 'Set project budgets' },

  // HR
  { key: 'hr.dashboard.view', department: 'HR', description: 'View HR dashboard' },
  { key: 'hr.employee.read', department: 'HR', description: 'View employees' },
  { key: 'hr.employee.manage', department: 'HR', description: 'Manage employees' },
  { key: 'hr.attendance.read', department: 'HR', description: 'View attendance' },
  { key: 'hr.attendance.manage', department: 'HR', description: 'Mark attendance' },
  { key: 'hr.payroll.read', department: 'HR', description: 'View payroll / wage summaries' },

  // Management
  { key: 'management.dashboard.view', department: 'MANAGEMENT', description: 'View executive dashboard' },
  { key: 'management.report.read', department: 'MANAGEMENT', description: 'View management reports' },

  // Health OS (only reachable for Health OS businesses - product-gated)
  { key: 'health.dashboard.view', department: 'HEALTH', description: 'View Health OS dashboard' },
  { key: 'health.patient.read', department: 'HEALTH', description: 'View patient profiles (demographics)' },
  { key: 'health.patient.manage', department: 'HEALTH', description: 'Register / edit patients, record consent' },
  { key: 'health.appointment.read', department: 'HEALTH', description: 'View appointments & queue' },
  { key: 'health.appointment.manage', department: 'HEALTH', description: 'Book, reschedule, check in, cancel' },
  { key: 'health.doctor.read', department: 'HEALTH', description: 'View doctors & schedules' },
  { key: 'health.doctor.manage', department: 'HEALTH', description: 'Manage doctor profiles & availability' },
  { key: 'health.emr.read', department: 'HEALTH', description: 'Read medical records of own patients' },
  { key: 'health.emr.write', department: 'HEALTH', description: 'Write & sign consultation notes' },
  { key: 'health.emr.all', department: 'HEALTH', description: 'Read any patient record without a care relationship' },
  { key: 'health.vitals.write', department: 'HEALTH', description: 'Record vital signs' },
  { key: 'health.prescription.read', department: 'HEALTH', description: 'View prescriptions' },
  { key: 'health.prescription.write', department: 'HEALTH', description: 'Write prescriptions' },
  { key: 'health.lab.read', department: 'HEALTH', description: 'View lab orders & reports' },
  { key: 'health.lab.order', department: 'HEALTH', description: 'Order lab tests' },
  { key: 'health.lab.manage', department: 'HEALTH', description: 'Collect samples & enter results' },
  { key: 'health.pharmacy.read', department: 'HEALTH', description: 'View medicine stock' },
  { key: 'health.pharmacy.manage', department: 'HEALTH', description: 'Manage medicines & receive batches' },
  { key: 'health.pharmacy.dispense', department: 'HEALTH', description: 'Dispense against prescriptions' },
  { key: 'health.ipd.read', department: 'HEALTH', description: 'View wards, beds & admissions' },
  { key: 'health.ipd.manage', department: 'HEALTH', description: 'Admit, transfer & discharge' },
  { key: 'health.report.read', department: 'HEALTH', description: 'View Health OS reports' },
  { key: 'health.settings.manage', department: 'HEALTH', description: 'Wards, lab catalog & clinical settings' },
  { key: 'health.privacy.manage', department: 'HEALTH', description: 'Record-access audit, consent & data erasure' },

  // Real Estate OS (only reachable for Real Estate OS businesses - product-gated)
  { key: 'realestate.dashboard.view', department: 'REAL_ESTATE', description: 'View Real Estate OS dashboard' },
  { key: 'realestate.property.read', department: 'REAL_ESTATE', description: 'View properties & listings' },
  { key: 'realestate.property.manage', department: 'REAL_ESTATE', description: 'Add / edit / delete properties, photos & status' },
  { key: 'realestate.visit.read', department: 'REAL_ESTATE', description: 'View site visits & appointments' },
  { key: 'realestate.visit.manage', department: 'REAL_ESTATE', description: 'Schedule, reassign & close site visits' },
  { key: 'realestate.deal.read', department: 'REAL_ESTATE', description: 'View sales, rentals, bookings & payment schedules' },
  { key: 'realestate.deal.manage', department: 'REAL_ESTATE', description: 'Create bookings & agreements, raise instalment invoices' },
  { key: 'realestate.client.read', department: 'REAL_ESTATE', description: 'View client profiles, preferences & history' },
  { key: 'realestate.client.manage', department: 'REAL_ESTATE', description: 'Edit client profiles & preferences' },
  { key: 'realestate.agent.read', department: 'REAL_ESTATE', description: 'View agents & performance' },
  { key: 'realestate.agent.manage', department: 'REAL_ESTATE', description: 'Manage agent profiles & commission rates' },
  { key: 'realestate.commission.read', department: 'REAL_ESTATE', description: 'View agent commissions' },
  { key: 'realestate.commission.manage', department: 'REAL_ESTATE', description: 'Approve & pay commissions' },
  { key: 'realestate.document.read', department: 'REAL_ESTATE', description: 'View & download documents' },
  { key: 'realestate.document.manage', department: 'REAL_ESTATE', description: 'Upload, share & delete documents' },
  { key: 'realestate.report.read', department: 'REAL_ESTATE', description: 'View Real Estate OS reports & analytics' },
  { key: 'realestate.settings.manage', department: 'REAL_ESTATE', description: 'Property types, amenities, commission & reminder settings' },
  { key: 'realestate.data.all', department: 'REAL_ESTATE', description: "See every agent's visits, deals & commissions (not just own)" },

  // Advertising & Marketing OS (only reachable for agency businesses - product-gated)
  { key: 'agency.dashboard.view', department: 'AGENCY', description: 'View Advertising & Marketing OS dashboard' },
  { key: 'agency.client.read', department: 'AGENCY', description: 'View client profiles, brand guidelines & communication history' },
  { key: 'agency.client.manage', department: 'AGENCY', description: 'Add / edit clients, assign account managers, log communication' },
  { key: 'agency.campaign.read', department: 'AGENCY', description: 'View campaigns, teams & performance' },
  { key: 'agency.campaign.manage', department: 'AGENCY', description: 'Create campaigns, set budgets & teams, record performance' },
  { key: 'agency.social.read', department: 'AGENCY', description: 'View social accounts, content calendar & engagement' },
  { key: 'agency.social.write', department: 'AGENCY', description: 'Draft posts and submit them for review' },
  { key: 'agency.social.manage', department: 'AGENCY', description: 'Manage social accounts, schedule & publish posts, record engagement' },
  { key: 'agency.creative.read', department: 'AGENCY', description: 'View & download creative assets' },
  { key: 'agency.creative.manage', department: 'AGENCY', description: 'Upload creatives & new versions, submit for review' },
  { key: 'agency.creative.approve', department: 'AGENCY', description: 'Approve creatives & posts or request changes' },
  { key: 'agency.budget.read', department: 'AGENCY', description: 'View campaign budgets, spend & financial summaries' },
  { key: 'agency.budget.manage', department: 'AGENCY', description: 'Record campaign & agency expenses, raise retainer invoices' },
  { key: 'agency.team.read', department: 'AGENCY', description: 'View team, availability & performance' },
  { key: 'agency.team.manage', department: 'AGENCY', description: 'Manage team profiles, specialties & availability' },
  { key: 'agency.report.read', department: 'AGENCY', description: 'View Advertising & Marketing OS reports & ROI' },
  { key: 'agency.settings.manage', department: 'AGENCY', description: 'Channels, categories, alerts & approval settings' },
  { key: 'agency.data.all', department: 'AGENCY', description: 'See every client and campaign (not just the ones you work on)' },

  // Agriculture OS (only reachable for farm businesses - product-gated)
  { key: 'agri.dashboard.view', department: 'AGRICULTURE', description: 'View Agriculture OS dashboard & weather' },
  { key: 'agri.farm.read', department: 'AGRICULTURE', description: 'View farms, fields & the farm map' },
  { key: 'agri.farm.manage', department: 'AGRICULTURE', description: 'Add / edit farms & fields, draw field boundaries' },
  { key: 'agri.crop.read', department: 'AGRICULTURE', description: 'View crop plans, stages & expected yield' },
  { key: 'agri.crop.manage', department: 'AGRICULTURE', description: 'Plan crops, update stages & close seasons' },
  { key: 'agri.activity.read', department: 'AGRICULTURE', description: 'View field activities' },
  { key: 'agri.activity.manage', department: 'AGRICULTURE', description: 'Plan, assign & edit field activities' },
  { key: 'agri.activity.complete', department: 'AGRICULTURE', description: 'Mark assigned field activities done (inputs, labour, observations)' },
  { key: 'agri.harvest.read', department: 'AGRICULTURE', description: 'View harvest records & stock of produce' },
  { key: 'agri.harvest.manage', department: 'AGRICULTURE', description: 'Record & edit harvests' },
  { key: 'agri.sale.read', department: 'AGRICULTURE', description: 'View produce sales & buyers' },
  { key: 'agri.sale.manage', department: 'AGRICULTURE', description: 'Record produce sales & raise buyer invoices' },
  { key: 'agri.report.read', department: 'AGRICULTURE', description: 'View Agriculture OS reports: yield, cost & profit per acre' },
  { key: 'agri.settings.manage', department: 'AGRICULTURE', description: 'Crops, units, labour rates & weather alert settings' },
  { key: 'agri.data.all', department: 'AGRICULTURE', description: 'See every field activity (not just the ones assigned to you)' },

  // Transport & Shipping OS (only reachable for transport businesses - product-gated)
  { key: 'transport.dashboard.view', department: 'TRANSPORT', description: 'View Transport & Shipping OS dashboard' },
  { key: 'transport.shipment.read', department: 'TRANSPORT', description: 'View shipments, tracking timeline & proof of delivery' },
  { key: 'transport.shipment.manage', department: 'TRANSPORT', description: 'Book & edit shipments, update status, assign drivers, handle returns' },
  { key: 'transport.delivery.update', department: 'TRANSPORT', description: 'Driver app: update assigned pickups & deliveries, capture proof of delivery, share location' },
  { key: 'transport.tracking.view', department: 'TRANSPORT', description: 'Live vehicle map, ETAs & route deviation alerts' },
  { key: 'transport.trip.read', department: 'TRANSPORT', description: 'View routes & trips' },
  { key: 'transport.trip.manage', department: 'TRANSPORT', description: 'Plan routes & trips, assign vehicles & drivers, dispatch' },
  { key: 'transport.fleet.read', department: 'TRANSPORT', description: 'View vehicles, fuel & maintenance history' },
  { key: 'transport.fleet.manage', department: 'TRANSPORT', description: 'Register vehicles, schedule maintenance, record fuel & running costs' },
  { key: 'transport.driver.read', department: 'TRANSPORT', description: 'View drivers, licences & performance' },
  { key: 'transport.driver.manage', department: 'TRANSPORT', description: 'Add / edit drivers, assign vehicles, mark attendance' },
  { key: 'transport.warehouse.read', department: 'TRANSPORT', description: 'View warehouses, stock & movements' },
  { key: 'transport.warehouse.manage', department: 'TRANSPORT', description: 'Receive & dispatch goods and shipments, move & adjust stock' },
  { key: 'transport.freight.read', department: 'TRANSPORT', description: 'View freight bookings, containers & milestones' },
  { key: 'transport.freight.manage', department: 'TRANSPORT', description: 'Create freight bookings, containers, schedules & milestones' },
  { key: 'transport.enquiry.read', department: 'TRANSPORT', description: 'View customer enquiries & communication history' },
  { key: 'transport.enquiry.manage', department: 'TRANSPORT', description: 'Log & answer customer enquiries, complaints & pickup requests' },
  { key: 'transport.document.read', department: 'TRANSPORT', description: 'View & download vehicle, driver & shipping documents' },
  { key: 'transport.document.manage', department: 'TRANSPORT', description: 'Upload & manage documents and expiry dates' },
  { key: 'transport.billing.read', department: 'TRANSPORT', description: 'View freight charges, driver payments & running costs' },
  { key: 'transport.billing.manage', department: 'TRANSPORT', description: 'Raise shipment & freight invoices, record driver payments' },
  { key: 'transport.report.read', department: 'TRANSPORT', description: 'View Transport & Shipping OS reports' },
  { key: 'transport.settings.manage', department: 'TRANSPORT', description: 'Shipment & vehicle categories, rates, delivery & alert settings' },
  { key: 'transport.data.all', department: 'TRANSPORT', description: 'See every trip & shipment (not just the ones assigned to you)' },

  // Retail OS (only reachable for retail businesses - product-gated)
  { key: 'retail.dashboard.view', department: 'RETAIL', description: 'View Retail OS dashboard' },
  { key: 'retail.product.read', department: 'RETAIL', description: 'View products, variants, prices & images' },
  { key: 'retail.product.manage', department: 'RETAIL', description: 'Add / edit products, variants, prices, images, categories & brands; bulk import' },
  { key: 'retail.inventory.read', department: 'RETAIL', description: 'View stock by store & warehouse, batches, serial numbers & movements' },
  { key: 'retail.inventory.manage', department: 'RETAIL', description: 'Adjust stock, transfer between locations, record batches & serial numbers' },
  { key: 'retail.order.read', department: 'RETAIL', description: 'View orders from every sales channel' },
  { key: 'retail.order.manage', department: 'RETAIL', description: 'Create & edit orders, change status, take payments, raise return requests' },
  { key: 'retail.pos.use', department: 'RETAIL', description: 'Use the POS: bill customers, open & close the cash register' },
  { key: 'retail.whatsapp.read', department: 'RETAIL', description: 'View WhatsApp conversations' },
  { key: 'retail.whatsapp.reply', department: 'RETAIL', description: 'Reply on WhatsApp, assign chats and turn them into orders' },
  { key: 'retail.whatsapp.manage', department: 'RETAIL', description: 'Connect the WhatsApp Business number, sync templates, automatic messages' },
  { key: 'retail.customer.read', department: 'RETAIL', description: 'View customers, purchase history & loyalty' },
  { key: 'retail.customer.manage', department: 'RETAIL', description: 'Add / edit customers, addresses, segments, consent, loyalty & feedback' },
  { key: 'retail.supplier.read', department: 'RETAIL', description: 'View suppliers, purchase orders, goods received & balances' },
  { key: 'retail.supplier.manage', department: 'RETAIL', description: 'Add suppliers, raise purchase orders, record purchase bills & supplier payments' },
  { key: 'retail.purchase.receive', department: 'RETAIL', description: 'Receive goods into stock (goods received note)' },
  { key: 'retail.location.manage', department: 'RETAIL', description: 'Create & edit stores and warehouses, assign managers' },
  { key: 'retail.delivery.read', department: 'RETAIL', description: 'View deliveries & proof of delivery' },
  { key: 'retail.delivery.manage', department: 'RETAIL', description: 'Create deliveries, assign delivery staff, handle failed deliveries' },
  { key: 'retail.delivery.update', department: 'RETAIL', description: 'Delivery app: update own deliveries, collect cash, capture proof of delivery' },
  { key: 'retail.return.read', department: 'RETAIL', description: 'View returns & refunds' },
  { key: 'retail.return.manage', department: 'RETAIL', description: 'Approve / reject returns, restock, refund & replace' },
  { key: 'retail.finance.read', department: 'RETAIL', description: 'View retail sales, collections, expenses, tax summary & profit and loss' },
  { key: 'retail.finance.manage', department: 'RETAIL', description: 'Record operating expenses and collect outstanding payments' },
  { key: 'retail.promotion.read', department: 'RETAIL', description: 'View promotions, coupons, loyalty & campaigns' },
  { key: 'retail.promotion.manage', department: 'RETAIL', description: 'Create promotions & coupons, send WhatsApp campaigns' },
  { key: 'retail.report.read', department: 'RETAIL', description: 'View Retail OS reports & export them' },
  { key: 'retail.settings.manage', department: 'RETAIL', description: 'Store settings: tax, units, order & stock rules, loyalty, payments, notifications' },
  { key: 'retail.data.all', department: 'RETAIL', description: 'See every order & WhatsApp chat (not just the ones assigned to you)' },
  // Car & Motorcycle OS (only reachable for car & motorcycle businesses - product-gated)
  { key: 'auto.dashboard.view', department: 'AUTOMOTIVE', description: 'View the workshop dashboard' },
  { key: 'auto.customer.read', department: 'AUTOMOTIVE', description: 'View customers, their vehicles & service history' },
  { key: 'auto.customer.manage', department: 'AUTOMOTIVE', description: 'Add / edit customers & vehicles' },
  { key: 'auto.appointment.read', department: 'AUTOMOTIVE', description: 'View service bookings' },
  { key: 'auto.appointment.manage', department: 'AUTOMOTIVE', description: 'Book, confirm, reschedule & cancel service bookings' },
  { key: 'auto.jobcard.read', department: 'AUTOMOTIVE', description: 'View job cards' },
  { key: 'auto.jobcard.manage', department: 'AUTOMOTIVE', description: 'Open job cards, prepare estimates, record approval, assign mechanics' },
  { key: 'auto.jobcard.work', department: 'AUTOMOTIVE', description: 'Mechanic: start work, tick tasks done, send for quality check' },
  { key: 'auto.qc.perform', department: 'AUTOMOTIVE', description: 'Run the quality check and pass or send back for rework' },
  { key: 'auto.delivery.manage', department: 'AUTOMOTIVE', description: 'Hand vehicles back to customers (delivery)' },
  { key: 'auto.parts.read', department: 'AUTOMOTIVE', description: 'View spare parts & stock' },
  { key: 'auto.parts.manage', department: 'AUTOMOTIVE', description: 'Add spare parts, stock in & adjust stock' },
  { key: 'auto.billing.read', department: 'AUTOMOTIVE', description: 'View job card invoices & payments' },
  { key: 'auto.billing.manage', department: 'AUTOMOTIVE', description: 'Raise invoices from job cards & record payments' },
  { key: 'auto.settings.manage', department: 'AUTOMOTIVE', description: 'Workshop settings: services, labour rate, tax, bays, QC checklist' },
  { key: 'auto.data.all', department: 'AUTOMOTIVE', description: 'See every job card (not just the ones assigned to you)' },
  // Training & Coaching OS (only reachable for training & coaching businesses - product-gated)
  { key: 'training.dashboard.view', department: 'TRAINING', description: 'View the Training & Coaching dashboard' },
  { key: 'training.enquiry.read', department: 'TRAINING', description: 'View enquiries, follow-ups and admissions' },
  { key: 'training.enquiry.manage', department: 'TRAINING', description: 'Add / edit enquiries, follow up, book demos & counselling, confirm admissions' },
  { key: 'training.learner.read', department: 'TRAINING', description: 'View learner & client profiles, attendance, progress and payment history' },
  { key: 'training.learner.manage', department: 'TRAINING', description: 'Add / edit learners & clients, documents and admissions' },
  { key: 'training.course.read', department: 'TRAINING', description: 'View courses, programs and batches' },
  { key: 'training.course.manage', department: 'TRAINING', description: 'Create / edit courses, publish & archive, manage batches' },
  { key: 'training.schedule.read', department: 'TRAINING', description: 'View the class & coaching calendar and attendance' },
  { key: 'training.schedule.manage', department: 'TRAINING', description: 'Schedule, reschedule & cancel sessions' },
  { key: 'training.attendance.mark', department: 'TRAINING', description: 'Mark learner and trainer attendance' },
  { key: 'training.staff.read', department: 'TRAINING', description: 'View trainers & team, workload and performance' },
  { key: 'training.staff.manage', department: 'TRAINING', description: 'Add / edit trainers & team members and their availability' },
  { key: 'training.learning.read', department: 'TRAINING', description: 'View learning materials, assignments and learner progress' },
  { key: 'training.learning.manage', department: 'TRAINING', description: 'Manage materials & assignments, update progress, observations & action plans' },
  { key: 'training.assessment.read', department: 'TRAINING', description: 'View assessments, results and certificates' },
  { key: 'training.assessment.manage', department: 'TRAINING', description: 'Create assessments, record scores & evaluate' },
  { key: 'training.certificate.issue', department: 'TRAINING', description: 'Issue & revoke course completion certificates' },
  { key: 'training.billing.read', department: 'TRAINING', description: 'View fees, invoices, payments & expenses' },
  { key: 'training.billing.manage', department: 'TRAINING', description: 'Raise invoices, record payments & refunds, record expenses' },
  { key: 'training.report.read', department: 'TRAINING', description: 'View Training & Coaching reports' },
  { key: 'training.settings.manage', department: 'TRAINING', description: 'Training settings: operations menu, assessments & certificates, tax, rooms' },
  { key: 'training.data.all', department: 'TRAINING', description: 'See every batch, session & learner (not just the ones you train)' },
];

const ALL = PERMISSIONS.map((p) => p.key);
/** Every staff permission — the client-portal permission is for clients only. */
const STAFF = ALL.filter((k) => k !== 'portal.view');
const DASHBOARDS = ALL.filter((k) => k.endsWith('.dashboard.view'));
const READS = STAFF.filter((k) => k.endsWith('.read') || k.endsWith('.dashboard.view'));
/** Non-clinical Health OS visibility for managers (no medical records). */
const HEALTH_OPS_READ = [
  'health.dashboard.view', 'health.patient.read', 'health.appointment.read', 'health.doctor.read',
  'health.ipd.read', 'health.pharmacy.read', 'health.lab.read', 'health.report.read',
];

/** Non-financial Real Estate OS visibility for generic managers. */
const REAL_ESTATE_OPS_READ = [
  'realestate.dashboard.view', 'realestate.property.read', 'realestate.visit.read', 'realestate.deal.read',
  'realestate.client.read', 'realestate.agent.read', 'realestate.document.read', 'realestate.report.read',
  'realestate.data.all',
];
const REAL_ESTATE_ALL = ALL.filter((k) => k.startsWith('realestate.'));

/** Non-financial Advertising & Marketing OS visibility for generic managers. */
const AGENCY_OPS_READ = [
  'agency.dashboard.view', 'agency.client.read', 'agency.campaign.read', 'agency.social.read',
  'agency.creative.read', 'agency.team.read', 'agency.report.read', 'agency.data.all',
];
const AGENCY_ALL = ALL.filter((k) => k.startsWith('agency.'));

/** Non-financial Agriculture OS visibility for generic managers. */
const AGRI_OPS_READ = [
  'agri.dashboard.view', 'agri.farm.read', 'agri.crop.read', 'agri.activity.read',
  'agri.harvest.read', 'agri.report.read', 'agri.data.all',
];
const AGRI_ALL = ALL.filter((k) => k.startsWith('agri.'));

/** Non-financial Transport & Shipping OS visibility for generic managers. */
const TRANSPORT_OPS_READ = [
  'transport.dashboard.view', 'transport.shipment.read', 'transport.tracking.view', 'transport.trip.read',
  'transport.fleet.read', 'transport.driver.read', 'transport.warehouse.read', 'transport.freight.read',
  'transport.enquiry.read', 'transport.document.read', 'transport.report.read', 'transport.data.all',
];
const TRANSPORT_ALL = ALL.filter((k) => k.startsWith('transport.'));
/** Staff dashboards for transport roles (no clinical dashboards). */
const TRANSPORT_DASHBOARDS = ['transport.dashboard.view', 'sales.dashboard.view', 'operations.dashboard.view', 'hr.dashboard.view'];

/** Non-financial Retail OS visibility for generic managers. */
const RETAIL_OPS_READ = [
  'retail.dashboard.view', 'retail.product.read', 'retail.inventory.read', 'retail.order.read', 'retail.whatsapp.read',
  'retail.customer.read', 'retail.supplier.read', 'retail.delivery.read', 'retail.return.read', 'retail.promotion.read',
  'retail.report.read', 'retail.data.all',
];
const RETAIL_ALL = ALL.filter((k) => k.startsWith('retail.'));
/** Counter work: billing, orders, WhatsApp chats and customers. */
const RETAIL_COUNTER = [
  'retail.dashboard.view', 'retail.product.read', 'retail.inventory.read', 'retail.order.read', 'retail.order.manage',
  'retail.pos.use', 'retail.whatsapp.read', 'retail.whatsapp.reply', 'retail.customer.read', 'retail.customer.manage',
  'retail.delivery.read', 'retail.return.read', 'retail.promotion.read', 'retail.data.all',
];
/** Non-financial Car & Motorcycle OS visibility for generic managers. */
const AUTO_OPS_READ = [
  'auto.dashboard.view', 'auto.customer.read', 'auto.appointment.read', 'auto.jobcard.read', 'auto.parts.read', 'auto.data.all',
];
const AUTO_ALL = ALL.filter((k) => k.startsWith('auto.'));
/** Front desk: customers, bookings, job cards & estimates. */
const AUTO_ADVISOR = [
  'auto.dashboard.view', 'auto.customer.read', 'auto.customer.manage', 'auto.appointment.read', 'auto.appointment.manage',
  'auto.jobcard.read', 'auto.jobcard.manage', 'auto.delivery.manage', 'auto.parts.read', 'auto.billing.read', 'auto.data.all',
];
/** Non-financial Training & Coaching OS visibility for generic managers. */
const TRAINING_OPS_READ = [
  'training.dashboard.view', 'training.enquiry.read', 'training.learner.read', 'training.course.read', 'training.schedule.read',
  'training.staff.read', 'training.learning.read', 'training.assessment.read', 'training.report.read', 'training.data.all',
];
const TRAINING_ALL = ALL.filter((k) => k.startsWith('training.'));
/** Everyday agency production work: projects + the task board. */
const AGENCY_WORK = ['operations.project.read', 'operations.task.read', 'operations.task.manage'];

export interface RoleTemplate {
  name: string;
  slug: string;
  description: string;
  permissions: string[];
}

export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    name: 'Owner',
    slug: 'owner',
    description: 'Full control over the business, including billing and roles.',
    permissions: STAFF,
  },
  {
    name: 'Admin',
    slug: 'admin',
    description: 'Administers the business; everything except account billing.',
    permissions: STAFF.filter((k) => k !== 'platform.account.manage'),
  },
  {
    name: 'Manager',
    slug: 'manager',
    description: 'Runs day-to-day departments and manages team members.',
    permissions: [
      ...DASHBOARDS,
      'platform.branch.manage',
      'platform.member.manage',
      'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update',
      'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'marketing.campaign.read', 'marketing.campaign.manage', 'website.view', 'website.manage',
      'operations.project.read', 'operations.project.manage',
      'operations.task.read', 'operations.task.manage',
      'operations.inventory.read', 'operations.inventory.manage',
      'finance.invoice.read', 'finance.payment.read', 'finance.expense.read',
      'finance.expense.manage', 'finance.budget.read',
      'hr.employee.read', 'hr.employee.manage', 'hr.attendance.read', 'hr.attendance.manage',
      'management.report.read',
      ...HEALTH_OPS_READ, 'health.appointment.manage',
      ...REAL_ESTATE_OPS_READ, 'realestate.visit.manage',
      ...AGENCY_OPS_READ,
      ...AGRI_OPS_READ,
      ...TRANSPORT_OPS_READ,
      ...RETAIL_OPS_READ,
      ...AUTO_OPS_READ,
      ...TRAINING_OPS_READ,
    ],
  },
  {
    // Construction OS only (see PRODUCT_ONLY_ROLES).
    name: 'Project Manager',
    slug: 'project-manager',
    description: 'Runs sites: projects, milestones, tasks, materials, crew attendance and site expenses.',
    permissions: [
      'operations.dashboard.view', 'hr.dashboard.view', 'management.dashboard.view',
      'operations.project.read', 'operations.project.manage',
      'operations.task.read', 'operations.task.manage',
      'operations.inventory.read', 'operations.inventory.manage',
      'hr.employee.read', 'hr.attendance.read', 'hr.attendance.manage',
      'finance.expense.read', 'finance.expense.manage', 'finance.budget.read',
      'sales.customer.read',
      'management.report.read',
    ],
  },
  {
    name: 'Accountant',
    slug: 'accountant',
    description: 'Finance: invoices, payments, expenses, budgets, payroll and reports.',
    permissions: [
      'finance.dashboard.view', 'management.dashboard.view',
      'finance.invoice.read', 'finance.invoice.manage',
      'finance.payment.read', 'finance.payment.manage',
      'finance.expense.read', 'finance.expense.manage',
      'finance.budget.read', 'finance.budget.manage',
      'hr.employee.read', 'hr.attendance.read', 'hr.payroll.read',
      'operations.project.read', 'operations.inventory.read',
      'sales.customer.read',
      'management.report.read',
      'health.dashboard.view', 'health.patient.read', 'health.report.read', 'health.pharmacy.read',
      'realestate.dashboard.view', 'realestate.property.read', 'realestate.deal.read', 'realestate.client.read',
      'realestate.agent.read', 'realestate.commission.read', 'realestate.commission.manage',
      'realestate.document.read', 'realestate.report.read', 'realestate.data.all',
      'agency.dashboard.view', 'agency.client.read', 'agency.campaign.read', 'agency.budget.read',
      'agency.budget.manage', 'agency.team.read', 'agency.report.read', 'agency.data.all',
      'agri.dashboard.view', 'agri.farm.read', 'agri.crop.read', 'agri.activity.read', 'agri.harvest.read',
      'agri.sale.read', 'agri.sale.manage', 'agri.report.read', 'agri.data.all',
      'transport.dashboard.view', 'transport.shipment.read', 'transport.trip.read', 'transport.fleet.read',
      'transport.driver.read', 'transport.freight.read', 'transport.document.read',
      'transport.billing.read', 'transport.billing.manage', 'transport.report.read', 'transport.data.all',
      'retail.dashboard.view', 'retail.order.read', 'retail.customer.read', 'retail.supplier.read', 'retail.delivery.read',
      'retail.return.read', 'retail.finance.read', 'retail.finance.manage', 'retail.report.read', 'retail.data.all',
      'auto.dashboard.view', 'auto.customer.read', 'auto.jobcard.read', 'auto.parts.read', 'auto.billing.read', 'auto.billing.manage', 'auto.data.all',
      'training.dashboard.view', 'training.learner.read', 'training.course.read', 'training.billing.read', 'training.billing.manage',
      'training.report.read', 'training.data.all',
    ],
  },
  {
    name: 'Member',
    slug: 'member',
    description: 'Standard staff access: read across departments, work on leads and tasks.',
    permissions: [
      ...READS.filter(
        (k) => !k.startsWith('finance.') && !k.startsWith('health.') && !k.startsWith('realestate.') && !k.startsWith('agency.') && !k.startsWith('agri.') && !k.startsWith('transport.') && !k.startsWith('retail.') && !k.startsWith('auto.') && !k.startsWith('training.') && k !== 'hr.payroll.read',
      ),
      'sales.lead.create', 'sales.lead.update',
      'operations.task.manage', 'website.view',
    ],
  },
  {
    name: 'Employee',
    slug: 'employee',
    description: 'Field / frontline staff: sees projects and works on assigned tasks.',
    permissions: [
      'operations.dashboard.view',
      'operations.project.read',
      'operations.task.read', 'operations.task.manage',
      'operations.inventory.read',
      // Real Estate OS: front-office staff see listings and the visit calendar.
      'realestate.dashboard.view', 'realestate.property.read', 'realestate.visit.read',
    ],
  },
  // Real Estate OS only (see PRODUCT_ONLY_ROLES)
  {
    name: 'Real Estate Manager',
    slug: 'real-estate-manager',
    description: 'Runs the agency: listings, leads, agents, bookings, sales, rentals, commissions and reports.',
    permissions: [
      ...REAL_ESTATE_ALL,
      ...DASHBOARDS.filter((k) => !k.startsWith('health.')),
      'platform.member.manage', 'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update', 'sales.lead.delete',
      'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'marketing.campaign.read', 'marketing.campaign.manage', 'website.view',
      'finance.invoice.read', 'finance.invoice.manage', 'finance.payment.read', 'finance.payment.manage',
      'finance.expense.read',
      'hr.employee.read', 'hr.attendance.read',
      'management.report.read',
    ],
  },
  {
    name: 'Property Manager',
    slug: 'property-manager',
    description: "Manages listings, owners' documents, rentals & leases, site visits and rent collection.",
    permissions: [
      'realestate.dashboard.view', 'realestate.property.read', 'realestate.property.manage',
      'realestate.visit.read', 'realestate.visit.manage', 'realestate.deal.read', 'realestate.deal.manage',
      'realestate.client.read', 'realestate.client.manage', 'realestate.agent.read',
      'realestate.document.read', 'realestate.document.manage', 'realestate.report.read', 'realestate.data.all',
      'sales.dashboard.view', 'sales.lead.read', 'sales.lead.create', 'sales.lead.update',
      'sales.customer.read', 'sales.customer.manage',
      'finance.invoice.read', 'finance.invoice.manage', 'finance.payment.read', 'finance.payment.manage',
    ],
  },
  {
    name: 'Sales Agent',
    slug: 'sales-agent',
    description: 'Works own leads, site visits and bookings; sees listings and own commissions only.',
    permissions: [
      'realestate.dashboard.view', 'realestate.property.read',
      'realestate.visit.read', 'realestate.visit.manage', 'realestate.deal.read', 'realestate.deal.manage',
      'realestate.client.read', 'realestate.commission.read',
      'realestate.document.read', 'realestate.document.manage',
      'sales.dashboard.view', 'sales.lead.read', 'sales.lead.create', 'sales.lead.update',
      'sales.customer.read', 'sales.customer.manage',
    ],
  },
  // Advertising & Marketing OS only (see PRODUCT_ONLY_ROLES)
  {
    name: 'Agency Manager',
    slug: 'agency-manager',
    description: 'Runs the agency: clients, campaigns, team, budgets, approvals, leads and reports.',
    permissions: [
      ...AGENCY_ALL,
      ...DASHBOARDS.filter((k) => !k.startsWith('health.') && !k.startsWith('realestate.')),
      'platform.member.manage', 'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update', 'sales.lead.delete',
      'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'operations.project.read', 'operations.project.manage', 'operations.task.read', 'operations.task.manage',
      'finance.invoice.read', 'finance.invoice.manage', 'finance.payment.read', 'finance.payment.manage',
      'finance.expense.read', 'finance.expense.manage',
      'hr.employee.read', 'hr.attendance.read',
      'management.report.read',
    ],
  },
  {
    name: 'Account Manager',
    slug: 'account-manager',
    description: 'Owns client relationships: own clients, their campaigns, approvals, projects and communication.',
    permissions: [
      'agency.dashboard.view', 'agency.client.read', 'agency.client.manage',
      'agency.campaign.read', 'agency.campaign.manage', 'agency.social.read', 'agency.social.write',
      'agency.creative.read', 'agency.creative.approve', 'agency.budget.read', 'agency.team.read', 'agency.report.read',
      ...AGENCY_WORK, 'operations.project.manage',
      'sales.dashboard.view', 'sales.lead.read', 'sales.lead.create', 'sales.lead.update',
      'sales.customer.read', 'sales.customer.manage',
      'finance.invoice.read',
    ],
  },
  {
    name: 'Marketing Manager',
    slug: 'marketing-manager',
    description: 'Plans and runs every campaign: strategy, budgets, teams, performance, content and approvals.',
    permissions: [
      'agency.dashboard.view', 'agency.client.read', 'agency.campaign.read', 'agency.campaign.manage',
      'agency.social.read', 'agency.social.write', 'agency.social.manage',
      'agency.creative.read', 'agency.creative.manage', 'agency.creative.approve',
      'agency.budget.read', 'agency.budget.manage', 'agency.team.read', 'agency.report.read', 'agency.data.all',
      ...AGENCY_WORK, 'operations.project.manage',
      'sales.lead.read', 'finance.expense.read',
    ],
  },
  {
    name: 'Social Media Manager',
    slug: 'social-media-manager',
    description: 'Runs client social accounts: content calendar, scheduling, publishing and engagement.',
    permissions: [
      'agency.dashboard.view', 'agency.client.read', 'agency.campaign.read',
      'agency.social.read', 'agency.social.write', 'agency.social.manage',
      'agency.creative.read', 'agency.creative.manage', 'agency.team.read',
      // Runs every client's accounts; no budget / campaign-management permissions.
      'agency.data.all',
      ...AGENCY_WORK,
    ],
  },
  {
    name: 'Graphic Designer',
    slug: 'graphic-designer',
    description: 'Creates and uploads creatives, works assigned tasks on own campaigns.',
    permissions: [
      'agency.dashboard.view', 'agency.client.read', 'agency.campaign.read', 'agency.social.read',
      'agency.creative.read', 'agency.creative.manage', 'agency.team.read',
      ...AGENCY_WORK,
    ],
  },
  {
    name: 'Content Writer',
    slug: 'content-writer',
    description: 'Writes copy and post captions, drafts social posts, works assigned tasks.',
    permissions: [
      'agency.dashboard.view', 'agency.client.read', 'agency.campaign.read',
      'agency.social.read', 'agency.social.write',
      'agency.creative.read', 'agency.creative.manage', 'agency.team.read',
      ...AGENCY_WORK,
    ],
  },
  {
    name: 'Sales Executive',
    slug: 'sales-executive',
    description: 'Wins new business and serves customers: leads, clients; in Retail OS the counter, POS, orders and WhatsApp chats.',
    permissions: [
      // data.all only widens client visibility here: no campaign / money permissions.
      'agency.dashboard.view', 'agency.client.read', 'agency.data.all',
      // Retail OS: counter staff see every order & chat of their branch (branch-scoped logins see only their branch).
      ...RETAIL_COUNTER,
      'sales.dashboard.view', 'sales.lead.read', 'sales.lead.create', 'sales.lead.update',
      'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'operations.task.read', 'operations.task.manage',
    ],
  },
  // Agriculture OS only (see PRODUCT_ONLY_ROLES)
  {
    name: 'Farm Manager',
    slug: 'farm-manager',
    description: 'Runs the farm: fields, crop plans, field work, inputs, harvest, produce sales, crew and reports.',
    permissions: [
      ...AGRI_ALL,
      ...DASHBOARDS.filter((k) => !k.startsWith('health.')),
      'platform.member.manage', 'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update',
      'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'marketing.campaign.read', 'website.view',
      'operations.project.read', 'operations.task.read', 'operations.task.manage',
      'operations.inventory.read', 'operations.inventory.manage',
      'finance.invoice.read', 'finance.invoice.manage', 'finance.payment.read', 'finance.payment.manage',
      'finance.expense.read', 'finance.expense.manage', 'finance.budget.read',
      'hr.employee.read', 'hr.employee.manage', 'hr.attendance.read', 'hr.attendance.manage',
      'management.report.read',
    ],
  },
  {
    name: 'Field Supervisor',
    slug: 'field-supervisor',
    description: 'Runs field work: plans and assigns activities, updates crop stages, records harvest and crew attendance.',
    permissions: [
      'agri.dashboard.view', 'agri.farm.read', 'agri.crop.read', 'agri.crop.manage',
      'agri.activity.read', 'agri.activity.manage', 'agri.activity.complete',
      'agri.harvest.read', 'agri.harvest.manage', 'agri.report.read', 'agri.data.all',
      'operations.inventory.read',
      'hr.dashboard.view', 'hr.employee.read', 'hr.attendance.read', 'hr.attendance.manage',
    ],
  },
  {
    name: 'Farm Worker',
    slug: 'farm-worker',
    description: 'Field crew: sees the farm map and crops, and marks their assigned activities done.',
    permissions: [
      'agri.dashboard.view', 'agri.farm.read', 'agri.crop.read', 'agri.activity.read', 'agri.activity.complete',
    ],
  },
  {
    name: 'Storekeeper',
    slug: 'storekeeper',
    description: 'Stores: seed, fertiliser & pesticide stock, inputs issued to fields, and harvested produce.',
    permissions: [
      'agri.dashboard.view', 'agri.farm.read', 'agri.crop.read', 'agri.activity.read', 'agri.data.all',
      'agri.harvest.read', 'agri.harvest.manage', 'agri.sale.read',
      'operations.dashboard.view', 'operations.inventory.read', 'operations.inventory.manage',
    ],
  },
  // Transport & Shipping OS only (see PRODUCT_ONLY_ROLES)
  {
    name: 'Operations Manager',
    slug: 'operations-manager',
    description: 'Runs transport operations: shipments, trips, fleet, drivers, warehouses, freight, billing and reports.',
    permissions: [
      ...TRANSPORT_ALL,
      ...DASHBOARDS.filter((k) => !k.startsWith('health.')),
      'platform.branch.manage', 'platform.member.manage', 'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update',
      'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'marketing.campaign.read', 'website.view',
      'operations.task.read', 'operations.task.manage', 'operations.inventory.read', 'operations.inventory.manage',
      'finance.invoice.read', 'finance.invoice.manage', 'finance.payment.read', 'finance.payment.manage',
      'finance.expense.read', 'finance.expense.manage', 'finance.budget.read',
      'hr.employee.read', 'hr.employee.manage', 'hr.attendance.read', 'hr.attendance.manage',
      'management.report.read',
    ],
  },
  {
    name: 'Fleet Manager',
    slug: 'fleet-manager',
    description: 'Vehicles, maintenance, fuel & running costs, drivers, licences & vehicle papers.',
    permissions: [
      ...TRANSPORT_DASHBOARDS,
      'transport.tracking.view', 'transport.trip.read', 'transport.shipment.read',
      'transport.fleet.read', 'transport.fleet.manage', 'transport.driver.read', 'transport.driver.manage',
      'transport.document.read', 'transport.document.manage', 'transport.billing.read',
      'transport.report.read', 'transport.data.all',
      'finance.expense.read', 'finance.expense.manage',
      'hr.employee.read', 'hr.attendance.read', 'hr.attendance.manage',
    ],
  },
  {
    name: 'Logistics Manager',
    slug: 'logistics-manager',
    description: 'Shipments, routes & trips, freight bookings, customer enquiries and delivery performance.',
    permissions: [
      ...TRANSPORT_DASHBOARDS,
      'transport.shipment.read', 'transport.shipment.manage', 'transport.tracking.view',
      'transport.trip.read', 'transport.trip.manage', 'transport.fleet.read', 'transport.driver.read',
      'transport.warehouse.read', 'transport.freight.read', 'transport.freight.manage',
      'transport.enquiry.read', 'transport.enquiry.manage', 'transport.document.read', 'transport.document.manage',
      'transport.billing.read', 'transport.report.read', 'transport.data.all',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update', 'sales.customer.read', 'sales.customer.manage',
      'finance.invoice.read',
    ],
  },
  {
    name: 'Warehouse Manager',
    slug: 'warehouse-manager',
    description: 'Warehouses: goods & shipments received and dispatched, stock by bin, movements.',
    permissions: [
      'transport.dashboard.view', 'operations.dashboard.view',
      'transport.warehouse.read', 'transport.warehouse.manage', 'transport.shipment.read',
      'transport.trip.read', 'transport.document.read', 'transport.report.read', 'transport.data.all',
      'sales.customer.read', 'operations.inventory.read', 'operations.inventory.manage',
    ],
  },
  {
    name: 'Dispatcher',
    slug: 'dispatcher',
    description: 'Books shipments, plans trips, assigns vehicles & drivers and watches the live map.',
    permissions: [
      'transport.dashboard.view',
      'transport.shipment.read', 'transport.shipment.manage', 'transport.tracking.view',
      'transport.trip.read', 'transport.trip.manage', 'transport.fleet.read', 'transport.driver.read',
      'transport.warehouse.read', 'transport.enquiry.read', 'transport.document.read', 'transport.data.all',
      'sales.customer.read', 'sales.customer.manage',
    ],
  },
  {
    name: 'Driver',
    slug: 'driver',
    description: 'Driver app: own trips, pickups & deliveries, proof of delivery, fuel & trip expenses, live location.',
    permissions: [
      'transport.dashboard.view', 'transport.trip.read', 'transport.shipment.read', 'transport.delivery.update',
    ],
  },
  {
    name: 'Customer Support',
    slug: 'customer-support',
    description: 'Answers customers: shipment status, enquiries, complaints and pickup requests.',
    permissions: [
      'transport.dashboard.view', 'sales.dashboard.view',
      'transport.shipment.read', 'transport.tracking.view', 'transport.trip.read',
      'transport.enquiry.read', 'transport.enquiry.manage', 'transport.document.read', 'transport.data.all',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update', 'sales.customer.read', 'sales.customer.manage',
    ],
  },
  // Retail OS only (see PRODUCT_ONLY_ROLES)
  {
    name: 'Store Manager',
    slug: 'store-manager',
    description: 'Runs the stores: products, stock, POS, orders from every channel, WhatsApp, purchases, deliveries, returns, finance, promotions and reports.',
    permissions: [
      ...RETAIL_ALL,
      ...DASHBOARDS.filter((k) => !k.startsWith('health.')),
      'platform.branch.manage', 'platform.member.manage', 'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update', 'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'marketing.campaign.read', 'website.view',
      'operations.task.read', 'operations.task.manage',
      'finance.invoice.read', 'finance.payment.read', 'finance.expense.read', 'finance.expense.manage', 'finance.budget.read',
      'hr.employee.read', 'hr.employee.manage', 'hr.attendance.read', 'hr.attendance.manage',
      'management.report.read',
    ],
  },
  {
    name: 'Branch Manager',
    slug: 'branch-manager',
    description: 'Runs one store: counter, orders, stock & transfers, goods received, deliveries, returns and staff attendance. Give a branch-scoped login to limit it to that branch.',
    permissions: [
      ...RETAIL_COUNTER,
      'retail.inventory.manage', 'retail.purchase.receive', 'retail.supplier.read',
      'retail.delivery.manage', 'retail.return.manage', 'retail.finance.read', 'retail.report.read',
      'sales.dashboard.view', 'hr.dashboard.view', 'sales.customer.read', 'sales.customer.manage',
      'hr.employee.read', 'hr.attendance.read', 'hr.attendance.manage',
    ],
  },
  {
    name: 'Inventory Manager',
    slug: 'inventory-manager',
    description: 'Products, prices, stock in every store & warehouse, transfers, adjustments, batches, serial numbers and goods received.',
    permissions: [
      'retail.dashboard.view', 'retail.product.read', 'retail.product.manage', 'retail.inventory.read', 'retail.inventory.manage',
      'retail.purchase.receive', 'retail.supplier.read', 'retail.order.read', 'retail.return.read', 'retail.report.read', 'retail.data.all',
      'operations.dashboard.view',
    ],
  },
  {
    name: 'Purchase Manager',
    slug: 'purchase-manager',
    description: 'Suppliers, purchase orders, goods received, purchase bills and supplier payments.',
    permissions: [
      'retail.dashboard.view', 'retail.product.read', 'retail.inventory.read', 'retail.supplier.read', 'retail.supplier.manage',
      'retail.purchase.receive', 'retail.report.read', 'retail.data.all',
      'finance.expense.read',
    ],
  },
  {
    name: 'Delivery Person',
    slug: 'delivery-person',
    description: 'Delivery app: own deliveries, call & navigate, collect cash on delivery, proof of delivery.',
    permissions: ['retail.delivery.update'],
  },
  // Training & Coaching OS only (see PRODUCT_ONLY_ROLES)
  {
    name: 'Academy Manager',
    slug: 'academy-manager',
    description: 'Runs the academy: enquiries & admissions, courses & batches, schedule, trainers, assessments, fees, reports and settings.',
    permissions: [
      ...TRAINING_ALL,
      ...DASHBOARDS.filter((k) => !k.startsWith('health.')),
      'platform.branch.manage', 'platform.member.manage', 'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update', 'sales.lead.delete', 'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'marketing.campaign.read', 'marketing.campaign.manage', 'website.view',
      'finance.invoice.read', 'finance.payment.read', 'finance.expense.read', 'finance.expense.manage',
      'hr.employee.read', 'hr.employee.manage', 'hr.attendance.read', 'hr.attendance.manage',
      'management.report.read',
    ],
  },
  {
    name: 'Trainer',
    slug: 'trainer',
    description: 'Teaches & coaches: own batches and sessions, attendance, learning materials, assignments, progress and evaluations.',
    permissions: [
      'training.dashboard.view', 'training.learner.read', 'training.course.read', 'training.schedule.read', 'training.attendance.mark',
      'training.staff.read', 'training.learning.read', 'training.learning.manage', 'training.assessment.read', 'training.assessment.manage',
    ],
  },
  {
    name: 'Counsellor',
    slug: 'counsellor',
    description: 'Front office: enquiries, follow-ups, demo & counselling sessions, admissions, learner records and fee collection.',
    permissions: [
      'training.dashboard.view', 'training.enquiry.read', 'training.enquiry.manage', 'training.learner.read', 'training.learner.manage',
      'training.course.read', 'training.schedule.read', 'training.schedule.manage', 'training.staff.read', 'training.billing.read',
      'training.billing.manage', 'training.data.all',
      'sales.dashboard.view', 'sales.lead.read', 'sales.lead.create', 'sales.lead.update', 'sales.customer.read', 'sales.customer.manage',
    ],
  },
  // Car & Motorcycle OS only (see PRODUCT_ONLY_ROLES)
  {
    name: 'Workshop Manager',
    slug: 'workshop-manager',
    description: 'Runs the workshop: bookings, job cards, mechanics, quality checks, spare parts, billing and settings.',
    permissions: [
      ...AUTO_ALL,
      ...DASHBOARDS.filter((k) => !k.startsWith('health.')),
      'platform.branch.manage', 'platform.member.manage', 'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update', 'sales.customer.read', 'sales.customer.manage',
      'operations.inventory.read', 'operations.inventory.manage',
      'finance.invoice.read', 'finance.payment.read', 'finance.expense.read', 'finance.expense.manage',
      'hr.employee.read', 'hr.employee.manage', 'hr.attendance.read', 'hr.attendance.manage',
      'management.report.read',
    ],
  },
  {
    name: 'Service Advisor',
    slug: 'service-advisor',
    description: 'Front desk: customers & vehicles, bookings, vehicle check-in, estimates, customer approval and delivery.',
    permissions: [...AUTO_ADVISOR, 'auto.billing.manage', 'sales.customer.read', 'sales.lead.read', 'sales.lead.create', 'sales.lead.update'],
  },
  {
    name: 'Mechanic',
    slug: 'mechanic',
    description: 'Workshop floor: own job cards, start work, tick tasks done and send the vehicle for quality check.',
    permissions: ['auto.dashboard.view', 'auto.jobcard.read', 'auto.jobcard.work', 'auto.parts.read'],
  },
  {
    name: 'Quality Inspector',
    slug: 'quality-inspector',
    description: 'Final inspection: runs the QC checklist and passes the vehicle or sends it back for rework.',
    permissions: ['auto.dashboard.view', 'auto.jobcard.read', 'auto.qc.perform', 'auto.data.all'],
  },
  {
    name: 'Spare Parts Manager',
    slug: 'parts-manager',
    description: 'Spare parts store: parts list, prices, stock in, adjustments and low-stock alerts.',
    permissions: ['auto.dashboard.view', 'auto.parts.read', 'auto.parts.manage', 'auto.jobcard.read', 'auto.data.all', 'operations.inventory.read', 'operations.inventory.manage'],
  },
  // Health OS only (see PRODUCT_ONLY_ROLES)
  {
    name: 'Doctor',
    slug: 'doctor',
    description: 'Consults patients: own appointments, medical records, prescriptions, lab orders, admissions.',
    permissions: [
      'health.dashboard.view', 'health.patient.read', 'health.patient.manage',
      'health.appointment.read', 'health.appointment.manage', 'health.doctor.read',
      'health.emr.read', 'health.emr.write', 'health.vitals.write',
      'health.prescription.read', 'health.prescription.write',
      'health.lab.read', 'health.lab.order', 'health.pharmacy.read',
      'health.ipd.read', 'health.ipd.manage',
    ],
  },
  {
    name: 'Nurse',
    slug: 'nurse',
    description: 'Ward & OPD care: vitals, check-in, bed management; reads records of patients under care.',
    permissions: [
      'health.dashboard.view', 'health.patient.read', 'health.appointment.read', 'health.appointment.manage',
      'health.doctor.read', 'health.emr.read', 'health.vitals.write', 'health.prescription.read',
      'health.lab.read', 'health.pharmacy.read', 'health.ipd.read', 'health.ipd.manage',
    ],
  },
  {
    name: 'Receptionist',
    slug: 'receptionist',
    description: 'Front desk: registers patients, books appointments, runs the queue and OPD billing. No clinical records.',
    permissions: [
      'health.dashboard.view', 'health.patient.read', 'health.patient.manage',
      'health.appointment.read', 'health.appointment.manage', 'health.doctor.read', 'health.ipd.read',
      'finance.invoice.read', 'finance.invoice.manage', 'finance.payment.read', 'finance.payment.manage',
    ],
  },
  {
    name: 'Lab Technician',
    slug: 'lab-technician',
    description: 'Laboratory: sample collection, result entry and reports.',
    permissions: [
      'health.dashboard.view', 'health.patient.read', 'health.lab.read', 'health.lab.order', 'health.lab.manage',
    ],
  },
  {
    name: 'Pharmacist',
    slug: 'pharmacist',
    description: 'Pharmacy: medicine stock, batches & expiry, dispensing and pharmacy billing.',
    permissions: [
      'health.dashboard.view', 'health.patient.read', 'health.prescription.read',
      'health.pharmacy.read', 'health.pharmacy.manage', 'health.pharmacy.dispense',
      'finance.invoice.read', 'finance.invoice.manage', 'finance.payment.read', 'finance.payment.manage',
    ],
  },
  {
    name: 'Patient',
    slug: 'patient',
    description: 'Patient portal: own appointments, prescriptions, lab reports and bills only.',
    permissions: ['portal.view'],
  },
  {
    // Construction OS + Real Estate OS + Advertising & Marketing OS + Agriculture OS buyers (see PRODUCT_ONLY_ROLES).
    name: 'Client',
    slug: 'client',
    description: 'Client / customer portal: sees only their own projects / property deals / produce purchases / shipments / store orders, shared documents, invoices and payments.',
    permissions: ['portal.view'],
  },
];
