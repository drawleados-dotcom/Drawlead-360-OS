-- Consulting OS + the platform OS Configuration Manager.
-- os_* tables: global, Super Admin managed (which operations each industry
-- sub-category shows; draft, versions). cs_* tables: tenant data, RLS in prisma/rls.sql.

-- CreateEnum
CREATE TYPE "OsModuleKind" AS ENUM ('DASHBOARD', 'CLIENTS', 'PROJECTS', 'MEETINGS', 'CALENDAR', 'DOCUMENTS', 'REPORTS', 'NOTIFICATIONS', 'LINK', 'RECORDS');

-- CreateEnum
CREATE TYPE "CsMeetingStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "CsMeetingMode" AS ENUM ('IN_PERSON', 'VIDEO', 'PHONE');

-- CreateEnum
CREATE TYPE "CsDocAccess" AS ENUM ('ALL_STAFF', 'RESTRICTED', 'PRIVATE');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'CONSULTING';

-- CreateTable
CREATE TABLE "os_operation_modules" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT NOT NULL,
    "kind" "OsModuleKind" NOT NULL,
    "categorySlug" TEXT,
    "isCommon" BOOLEAN NOT NULL DEFAULT false,
    "route" TEXT,
    "permission" TEXT,
    "schema" JSONB,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMP(3),
    "createdById" UUID,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "os_operation_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_configurations" (
    "id" UUID NOT NULL,
    "industryKey" TEXT NOT NULL,
    "categorySlug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "hasDraft" BOOLEAN NOT NULL DEFAULT false,
    "publishedVersion" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "draftSavedAt" TIMESTAMP(3),
    "createdById" UUID,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "os_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_configuration_items" (
    "id" UUID NOT NULL,
    "configurationId" UUID NOT NULL,
    "moduleId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT,
    "icon" TEXT,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "roles" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "os_configuration_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_configuration_versions" (
    "id" UUID NOT NULL,
    "configurationId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "note" TEXT,
    "publishedById" UUID,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "os_configuration_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cs_records" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "moduleKey" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "customerId" UUID,
    "ownerUserId" UUID,
    "dueDate" TIMESTAMP(3),
    "data" JSONB NOT NULL DEFAULT '{}',
    "searchText" TEXT NOT NULL DEFAULT '',
    "createdById" UUID,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cs_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cs_record_events" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "recordId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "content" TEXT,
    "changes" JSONB,
    "actorUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cs_record_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cs_meetings" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "customerId" UUID,
    "consultantUserId" UUID,
    "recordId" UUID,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "mode" "CsMeetingMode" NOT NULL DEFAULT 'IN_PERSON',
    "location" TEXT,
    "status" "CsMeetingStatus" NOT NULL DEFAULT 'SCHEDULED',
    "agenda" TEXT,
    "notes" TEXT,
    "outcome" TEXT,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cs_meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cs_documents" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "customerId" UUID,
    "recordId" UUID,
    "access" "CsDocAccess" NOT NULL DEFAULT 'ALL_STAFF',
    "accessRoles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedById" UUID,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cs_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cs_document_versions" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "documentId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "note" TEXT,
    "uploadedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cs_document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "os_operation_modules_key_key" ON "os_operation_modules"("key");

-- CreateIndex
CREATE INDEX "os_operation_modules_categorySlug_idx" ON "os_operation_modules"("categorySlug");

-- CreateIndex
CREATE UNIQUE INDEX "os_configurations_industryKey_key" ON "os_configurations"("industryKey");

-- CreateIndex
CREATE INDEX "os_configurations_categorySlug_idx" ON "os_configurations"("categorySlug");

-- CreateIndex
CREATE INDEX "os_configuration_items_moduleId_idx" ON "os_configuration_items"("moduleId");

-- CreateIndex
CREATE UNIQUE INDEX "os_configuration_items_configurationId_moduleId_key" ON "os_configuration_items"("configurationId", "moduleId");

-- CreateIndex
CREATE UNIQUE INDEX "os_configuration_versions_configurationId_version_key" ON "os_configuration_versions"("configurationId", "version");

-- CreateIndex
CREATE INDEX "cs_records_businessId_moduleKey_status_idx" ON "cs_records"("businessId", "moduleKey", "status");

-- CreateIndex
CREATE INDEX "cs_records_businessId_moduleKey_updatedAt_idx" ON "cs_records"("businessId", "moduleKey", "updatedAt");

-- CreateIndex
CREATE INDEX "cs_records_customerId_idx" ON "cs_records"("customerId");

-- CreateIndex
CREATE INDEX "cs_records_ownerUserId_idx" ON "cs_records"("ownerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "cs_records_businessId_moduleKey_number_key" ON "cs_records"("businessId", "moduleKey", "number");

-- CreateIndex
CREATE INDEX "cs_record_events_recordId_createdAt_idx" ON "cs_record_events"("recordId", "createdAt");

-- CreateIndex
CREATE INDEX "cs_record_events_businessId_idx" ON "cs_record_events"("businessId");

-- CreateIndex
CREATE INDEX "cs_meetings_businessId_startAt_idx" ON "cs_meetings"("businessId", "startAt");

-- CreateIndex
CREATE INDEX "cs_meetings_consultantUserId_startAt_idx" ON "cs_meetings"("consultantUserId", "startAt");

-- CreateIndex
CREATE INDEX "cs_meetings_customerId_idx" ON "cs_meetings"("customerId");

-- CreateIndex
CREATE INDEX "cs_documents_businessId_category_idx" ON "cs_documents"("businessId", "category");

-- CreateIndex
CREATE INDEX "cs_documents_customerId_idx" ON "cs_documents"("customerId");

-- CreateIndex
CREATE INDEX "cs_documents_recordId_idx" ON "cs_documents"("recordId");

-- CreateIndex
CREATE INDEX "cs_document_versions_businessId_idx" ON "cs_document_versions"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "cs_document_versions_documentId_version_key" ON "cs_document_versions"("documentId", "version");

-- AddForeignKey
ALTER TABLE "os_configuration_items" ADD CONSTRAINT "os_configuration_items_configurationId_fkey" FOREIGN KEY ("configurationId") REFERENCES "os_configurations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_configuration_items" ADD CONSTRAINT "os_configuration_items_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "os_operation_modules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_configuration_versions" ADD CONSTRAINT "os_configuration_versions_configurationId_fkey" FOREIGN KEY ("configurationId") REFERENCES "os_configurations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_records" ADD CONSTRAINT "cs_records_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_records" ADD CONSTRAINT "cs_records_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_record_events" ADD CONSTRAINT "cs_record_events_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_record_events" ADD CONSTRAINT "cs_record_events_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "cs_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_meetings" ADD CONSTRAINT "cs_meetings_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_meetings" ADD CONSTRAINT "cs_meetings_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_meetings" ADD CONSTRAINT "cs_meetings_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "cs_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_documents" ADD CONSTRAINT "cs_documents_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_documents" ADD CONSTRAINT "cs_documents_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_documents" ADD CONSTRAINT "cs_documents_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "cs_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_document_versions" ADD CONSTRAINT "cs_document_versions_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cs_document_versions" ADD CONSTRAINT "cs_document_versions_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "cs_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

