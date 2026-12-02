-- Training & Coaching OS: trainers & team, courses, batches, learner profiles,
-- admissions, sessions & attendance, learning materials, assignments & progress,
-- assessments, results, certificates, fee links to Finance invoices, feedback;
-- TRAINING department. Additive only. RLS policies: prisma/rls.sql.

-- CreateEnum
CREATE TYPE "TrainingLearnerStatus" AS ENUM ('ACTIVE', 'ON_HOLD', 'COMPLETED', 'DISCONTINUED');

-- CreateEnum
CREATE TYPE "TrainingCourseStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ACTIVE', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TrainingSessionStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'RESCHEDULED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TrainingAttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

-- CreateEnum
CREATE TYPE "TrainingProgressStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TrainingResultStatus" AS ENUM ('PENDING', 'SUBMITTED', 'EVALUATED', 'PASSED', 'FAILED', 'CERTIFIED');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'TRAINING';

-- CreateTable
CREATE TABLE "training_staff" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'TRAINER',
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "role" TEXT NOT NULL,
    "employment" TEXT NOT NULL DEFAULT 'FULL_TIME',
    "qualifications" TEXT,
    "specializations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "experienceYears" INTEGER NOT NULL DEFAULT 0,
    "availability" JSONB,
    "sessionRate" INTEGER NOT NULL DEFAULT 0,
    "monthlySalary" INTEGER NOT NULL DEFAULT 0,
    "bio" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "userId" UUID,
    "joinedAt" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_courses" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "description" TEXT,
    "deliveryMode" TEXT NOT NULL DEFAULT 'OFFLINE',
    "format" TEXT NOT NULL DEFAULT 'GROUP',
    "level" TEXT,
    "durationWeeks" INTEGER NOT NULL DEFAULT 0,
    "totalHours" INTEGER NOT NULL DEFAULT 0,
    "sessionsPlanned" INTEGER NOT NULL DEFAULT 0,
    "fee" INTEGER NOT NULL DEFAULT 0,
    "admissionFee" INTEGER NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 18,
    "capacity" INTEGER NOT NULL DEFAULT 20,
    "prerequisites" TEXT,
    "objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "curriculum" JSONB,
    "packages" JSONB,
    "trainerRequirements" TEXT,
    "leadTrainerId" UUID,
    "certification" BOOLEAN NOT NULL DEFAULT true,
    "passPercent" INTEGER NOT NULL DEFAULT 40,
    "minAttendance" INTEGER NOT NULL DEFAULT 75,
    "status" "TrainingCourseStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_batches" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "courseId" UUID NOT NULL,
    "trainerId" UUID,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "schedule" TEXT,
    "deliveryMode" TEXT NOT NULL DEFAULT 'OFFLINE',
    "venue" TEXT,
    "meetingLink" TEXT,
    "capacity" INTEGER NOT NULL DEFAULT 20,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_learners" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'INDIVIDUAL',
    "organization" TEXT,
    "designation" TEXT,
    "education" TEXT,
    "occupation" TEXT,
    "experienceYears" INTEGER,
    "dateOfBirth" DATE,
    "gender" TEXT,
    "guardianName" TEXT,
    "guardianPhone" TEXT,
    "objectives" TEXT,
    "status" "TrainingLearnerStatus" NOT NULL DEFAULT 'ACTIVE',
    "documents" JSONB,
    "trainerNotes" TEXT,
    "leadId" UUID,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_learners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_enrollments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "learnerId" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "batchId" UUID,
    "leadId" UUID,
    "admissionDate" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "seats" INTEGER NOT NULL DEFAULT 1,
    "fee" INTEGER NOT NULL DEFAULT 0,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "admissionFee" INTEGER NOT NULL DEFAULT 0,
    "paymentPlan" TEXT NOT NULL DEFAULT 'FULL',
    "installments" INTEGER NOT NULL DEFAULT 1,
    "progressPct" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_sessions" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CLASS',
    "title" TEXT NOT NULL,
    "topic" TEXT,
    "batchId" UUID,
    "courseId" UUID,
    "trainerId" UUID,
    "learnerId" UUID,
    "leadId" UUID,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'OFFLINE',
    "room" TEXT,
    "meetingLink" TEXT,
    "status" "TrainingSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "seriesId" UUID,
    "originalStartAt" TIMESTAMP(3),
    "rescheduleReason" TEXT,
    "cancelReason" TEXT,
    "trainerAttendance" "TrainingAttendanceStatus",
    "notes" TEXT,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_attendance" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "learnerId" UUID NOT NULL,
    "status" "TrainingAttendanceStatus" NOT NULL,
    "note" TEXT,
    "markedByUserId" UUID,
    "markedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_materials" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "module" TEXT,
    "lesson" TEXT,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'DOCUMENT',
    "url" TEXT,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_assignments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "batchId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'ASSIGNMENT',
    "dueDate" DATE,
    "maxScore" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_progress" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "learnerId" UUID NOT NULL,
    "enrollmentId" UUID,
    "assignmentId" UUID,
    "kind" TEXT NOT NULL DEFAULT 'GOAL',
    "title" TEXT NOT NULL,
    "status" "TrainingProgressStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "progressPct" INTEGER NOT NULL DEFAULT 0,
    "dueDate" DATE,
    "completedAt" TIMESTAMP(3),
    "score" DOUBLE PRECISION,
    "submissionUrl" TEXT,
    "observation" TEXT,
    "feedback" TEXT,
    "improvementAreas" TEXT,
    "updatedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_assessments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "batchId" UUID,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'TEST',
    "scheduledAt" TIMESTAMP(3),
    "durationMins" INTEGER,
    "maxScore" INTEGER NOT NULL DEFAULT 100,
    "passScore" INTEGER NOT NULL DEFAULT 40,
    "isFinal" BOOLEAN NOT NULL DEFAULT false,
    "instructions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_results" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "learnerId" UUID NOT NULL,
    "enrollmentId" UUID,
    "status" "TrainingResultStatus" NOT NULL DEFAULT 'PENDING',
    "score" DOUBLE PRECISION,
    "grade" TEXT,
    "evaluatorId" UUID,
    "submittedAt" TIMESTAMP(3),
    "evaluatedAt" TIMESTAMP(3),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_certificates" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "verifyCode" TEXT NOT NULL,
    "learnerId" UUID NOT NULL,
    "enrollmentId" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "grade" TEXT,
    "scorePct" DOUBLE PRECISION,
    "attendancePct" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "revokedAt" TIMESTAMP(3),
    "revokeReason" TEXT,
    "issuedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_fees" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "learnerId" UUID NOT NULL,
    "enrollmentId" UUID,
    "courseId" UUID,
    "kind" TEXT NOT NULL DEFAULT 'COURSE_FEE',
    "installmentNo" INTEGER,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "refundedAmount" INTEGER NOT NULL DEFAULT 0,
    "refundReason" TEXT,
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_fees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_feedback" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "learnerId" UUID NOT NULL,
    "courseId" UUID,
    "trainerId" UUID,
    "sessionId" UUID,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "training_staff_businessId_kind_idx" ON "training_staff"("businessId", "kind");

-- CreateIndex
CREATE INDEX "training_staff_userId_idx" ON "training_staff"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "training_staff_businessId_code_key" ON "training_staff"("businessId", "code");

-- CreateIndex
CREATE INDEX "training_courses_businessId_status_idx" ON "training_courses"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "training_courses_businessId_code_key" ON "training_courses"("businessId", "code");

-- CreateIndex
CREATE INDEX "training_batches_courseId_idx" ON "training_batches"("courseId");

-- CreateIndex
CREATE INDEX "training_batches_trainerId_idx" ON "training_batches"("trainerId");

-- CreateIndex
CREATE UNIQUE INDEX "training_batches_businessId_code_key" ON "training_batches"("businessId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "training_learners_customerId_key" ON "training_learners"("customerId");

-- CreateIndex
CREATE INDEX "training_learners_businessId_status_idx" ON "training_learners"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "training_learners_businessId_code_key" ON "training_learners"("businessId", "code");

-- CreateIndex
CREATE INDEX "training_enrollments_learnerId_idx" ON "training_enrollments"("learnerId");

-- CreateIndex
CREATE INDEX "training_enrollments_courseId_idx" ON "training_enrollments"("courseId");

-- CreateIndex
CREATE INDEX "training_enrollments_batchId_idx" ON "training_enrollments"("batchId");

-- CreateIndex
CREATE INDEX "training_enrollments_businessId_status_idx" ON "training_enrollments"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "training_enrollments_businessId_number_key" ON "training_enrollments"("businessId", "number");

-- CreateIndex
CREATE INDEX "training_sessions_businessId_startAt_idx" ON "training_sessions"("businessId", "startAt");

-- CreateIndex
CREATE INDEX "training_sessions_batchId_idx" ON "training_sessions"("batchId");

-- CreateIndex
CREATE INDEX "training_sessions_trainerId_idx" ON "training_sessions"("trainerId");

-- CreateIndex
CREATE INDEX "training_sessions_learnerId_idx" ON "training_sessions"("learnerId");

-- CreateIndex
CREATE INDEX "training_sessions_leadId_idx" ON "training_sessions"("leadId");

-- CreateIndex
CREATE INDEX "training_sessions_seriesId_idx" ON "training_sessions"("seriesId");

-- CreateIndex
CREATE INDEX "training_attendance_businessId_idx" ON "training_attendance"("businessId");

-- CreateIndex
CREATE INDEX "training_attendance_learnerId_idx" ON "training_attendance"("learnerId");

-- CreateIndex
CREATE UNIQUE INDEX "training_attendance_sessionId_learnerId_key" ON "training_attendance"("sessionId", "learnerId");

-- CreateIndex
CREATE INDEX "training_materials_businessId_idx" ON "training_materials"("businessId");

-- CreateIndex
CREATE INDEX "training_materials_courseId_idx" ON "training_materials"("courseId");

-- CreateIndex
CREATE INDEX "training_assignments_businessId_idx" ON "training_assignments"("businessId");

-- CreateIndex
CREATE INDEX "training_assignments_courseId_idx" ON "training_assignments"("courseId");

-- CreateIndex
CREATE INDEX "training_assignments_batchId_idx" ON "training_assignments"("batchId");

-- CreateIndex
CREATE INDEX "training_progress_businessId_kind_idx" ON "training_progress"("businessId", "kind");

-- CreateIndex
CREATE INDEX "training_progress_learnerId_idx" ON "training_progress"("learnerId");

-- CreateIndex
CREATE INDEX "training_progress_enrollmentId_idx" ON "training_progress"("enrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "training_progress_assignmentId_learnerId_key" ON "training_progress"("assignmentId", "learnerId");

-- CreateIndex
CREATE INDEX "training_assessments_businessId_idx" ON "training_assessments"("businessId");

-- CreateIndex
CREATE INDEX "training_assessments_courseId_idx" ON "training_assessments"("courseId");

-- CreateIndex
CREATE INDEX "training_results_businessId_status_idx" ON "training_results"("businessId", "status");

-- CreateIndex
CREATE INDEX "training_results_learnerId_idx" ON "training_results"("learnerId");

-- CreateIndex
CREATE UNIQUE INDEX "training_results_assessmentId_learnerId_key" ON "training_results"("assessmentId", "learnerId");

-- CreateIndex
CREATE UNIQUE INDEX "training_certificates_verifyCode_key" ON "training_certificates"("verifyCode");

-- CreateIndex
CREATE INDEX "training_certificates_learnerId_idx" ON "training_certificates"("learnerId");

-- CreateIndex
CREATE INDEX "training_certificates_enrollmentId_idx" ON "training_certificates"("enrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "training_certificates_businessId_number_key" ON "training_certificates"("businessId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "training_fees_invoiceId_key" ON "training_fees"("invoiceId");

-- CreateIndex
CREATE INDEX "training_fees_businessId_idx" ON "training_fees"("businessId");

-- CreateIndex
CREATE INDEX "training_fees_learnerId_idx" ON "training_fees"("learnerId");

-- CreateIndex
CREATE INDEX "training_fees_enrollmentId_idx" ON "training_fees"("enrollmentId");

-- CreateIndex
CREATE INDEX "training_fees_courseId_idx" ON "training_fees"("courseId");

-- CreateIndex
CREATE INDEX "training_feedback_businessId_idx" ON "training_feedback"("businessId");

-- CreateIndex
CREATE INDEX "training_feedback_learnerId_idx" ON "training_feedback"("learnerId");

-- CreateIndex
CREATE INDEX "training_feedback_trainerId_idx" ON "training_feedback"("trainerId");

-- CreateIndex
CREATE INDEX "training_feedback_courseId_idx" ON "training_feedback"("courseId");

-- AddForeignKey
ALTER TABLE "training_staff" ADD CONSTRAINT "training_staff_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_courses" ADD CONSTRAINT "training_courses_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_courses" ADD CONSTRAINT "training_courses_leadTrainerId_fkey" FOREIGN KEY ("leadTrainerId") REFERENCES "training_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_batches" ADD CONSTRAINT "training_batches_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_batches" ADD CONSTRAINT "training_batches_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_batches" ADD CONSTRAINT "training_batches_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "training_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_learners" ADD CONSTRAINT "training_learners_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_learners" ADD CONSTRAINT "training_learners_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_learners" ADD CONSTRAINT "training_learners_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_enrollments" ADD CONSTRAINT "training_enrollments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_enrollments" ADD CONSTRAINT "training_enrollments_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "training_learners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_enrollments" ADD CONSTRAINT "training_enrollments_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_enrollments" ADD CONSTRAINT "training_enrollments_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "training_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_enrollments" ADD CONSTRAINT "training_enrollments_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "training_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "training_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "training_learners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_attendance" ADD CONSTRAINT "training_attendance_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_attendance" ADD CONSTRAINT "training_attendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "training_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_attendance" ADD CONSTRAINT "training_attendance_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "training_learners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_assignments" ADD CONSTRAINT "training_assignments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_assignments" ADD CONSTRAINT "training_assignments_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_assignments" ADD CONSTRAINT "training_assignments_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "training_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_progress" ADD CONSTRAINT "training_progress_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_progress" ADD CONSTRAINT "training_progress_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "training_learners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_progress" ADD CONSTRAINT "training_progress_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "training_enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_progress" ADD CONSTRAINT "training_progress_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "training_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_assessments" ADD CONSTRAINT "training_assessments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_assessments" ADD CONSTRAINT "training_assessments_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_assessments" ADD CONSTRAINT "training_assessments_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "training_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_results" ADD CONSTRAINT "training_results_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_results" ADD CONSTRAINT "training_results_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "training_assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_results" ADD CONSTRAINT "training_results_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "training_learners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_results" ADD CONSTRAINT "training_results_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "training_enrollments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_results" ADD CONSTRAINT "training_results_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "training_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_certificates" ADD CONSTRAINT "training_certificates_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_certificates" ADD CONSTRAINT "training_certificates_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "training_learners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_certificates" ADD CONSTRAINT "training_certificates_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "training_enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_certificates" ADD CONSTRAINT "training_certificates_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_fees" ADD CONSTRAINT "training_fees_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_fees" ADD CONSTRAINT "training_fees_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_fees" ADD CONSTRAINT "training_fees_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "training_learners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_fees" ADD CONSTRAINT "training_fees_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "training_enrollments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_fees" ADD CONSTRAINT "training_fees_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "training_learners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "training_courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "training_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "training_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

