-- Advertising & Marketing OS: agency team, client profiles & interactions,
-- campaigns (team, daily metrics), social accounts & posts, creative assets
-- with versioned files and approval reviews; campaign links on projects,
-- tasks and expenses; lead follow-up date. RLS policies: prisma/rls.sql.

-- CreateEnum
CREATE TYPE "AgencySpecialty" AS ENUM ('ACCOUNT_MANAGER', 'MARKETING_MANAGER', 'SOCIAL_MEDIA_MANAGER', 'GRAPHIC_DESIGNER', 'CONTENT_WRITER', 'VIDEO_EDITOR', 'PERFORMANCE_MARKETER', 'SEO_SPECIALIST', 'SALES_EXECUTIVE', 'STRATEGIST', 'OTHER');

-- CreateEnum
CREATE TYPE "MemberAvailability" AS ENUM ('AVAILABLE', 'BUSY', 'ON_LEAVE');

-- CreateEnum
CREATE TYPE "AgencyClientStatus" AS ENUM ('PROSPECT', 'ACTIVE', 'ON_HOLD', 'CHURNED');

-- CreateEnum
CREATE TYPE "InteractionType" AS ENUM ('CALL', 'EMAIL', 'MEETING', 'WHATSAPP', 'NOTE');

-- CreateEnum
CREATE TYPE "CampaignObjective" AS ENUM ('AWARENESS', 'TRAFFIC', 'ENGAGEMENT', 'LEADS', 'SALES', 'APP_INSTALLS', 'VIDEO_VIEWS');

-- CreateEnum
CREATE TYPE "AdCampaignStatus" AS ENUM ('PLANNING', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SocialPlatform" AS ENUM ('INSTAGRAM', 'FACEBOOK', 'LINKEDIN', 'X', 'YOUTUBE', 'PINTEREST', 'THREADS', 'GOOGLE_BUSINESS');

-- CreateEnum
CREATE TYPE "SocialPostStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CreativeKind" AS ENUM ('IMAGE', 'VIDEO', 'DOCUMENT', 'AUDIO', 'OTHER');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('SUBMITTED', 'COMMENT', 'CHANGES_REQUESTED', 'APPROVED');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'AGENCY';

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "followUpAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "campaignId" UUID,
ADD COLUMN     "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM';

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "campaignId" UUID;

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "campaignId" UUID;

-- CreateTable
CREATE TABLE "agency_members" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "userId" UUID,
    "employeeId" UUID,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "specialty" "AgencySpecialty" NOT NULL DEFAULT 'OTHER',
    "title" TEXT,
    "color" TEXT NOT NULL DEFAULT '#db2777',
    "availability" "MemberAvailability" NOT NULL DEFAULT 'AVAILABLE',
    "availableFrom" DATE,
    "weeklyCapacity" INTEGER NOT NULL DEFAULT 40,
    "skills" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agency_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agency_clients" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "status" "AgencyClientStatus" NOT NULL DEFAULT 'ACTIVE',
    "industry" TEXT,
    "website" TEXT,
    "contactPerson" TEXT,
    "contactRole" TEXT,
    "accountManagerId" UUID,
    "retainerFee" INTEGER NOT NULL DEFAULT 0,
    "contractStart" DATE,
    "contractEnd" DATE,
    "tags" JSONB,
    "brandColors" JSONB,
    "brandFonts" TEXT,
    "brandVoice" TEXT,
    "brandDos" TEXT,
    "brandDonts" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agency_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_interactions" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "type" "InteractionType" NOT NULL DEFAULT 'NOTE',
    "subject" TEXT NOT NULL,
    "notes" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "followUpAt" TIMESTAMP(3),
    "actorUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_interactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_campaigns" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "clientId" UUID NOT NULL,
    "objective" "CampaignObjective" NOT NULL DEFAULT 'AWARENESS',
    "status" "AdCampaignStatus" NOT NULL DEFAULT 'PLANNING',
    "channels" JSONB NOT NULL,
    "startDate" DATE,
    "endDate" DATE,
    "budget" INTEGER NOT NULL DEFAULT 0,
    "managerId" UUID,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT,
    "targetAudience" TEXT,
    "targets" JSONB,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ad_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_campaign_members" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "role" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ad_campaign_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_metrics" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "channel" TEXT NOT NULL,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "leads" INTEGER NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "revenue" INTEGER NOT NULL DEFAULT 0,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_accounts" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "handle" TEXT NOT NULL,
    "profileUrl" TEXT,
    "followers" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_posts" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "campaignId" UUID,
    "assetId" UUID,
    "ownerId" UUID,
    "postType" TEXT NOT NULL DEFAULT 'Post',
    "title" TEXT,
    "caption" TEXT NOT NULL,
    "hashtags" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "status" "SocialPostStatus" NOT NULL DEFAULT 'DRAFT',
    "needsClientOk" BOOLEAN NOT NULL DEFAULT false,
    "approvedAt" TIMESTAMP(3),
    "approvedByUserId" UUID,
    "publishedAt" TIMESTAMP(3),
    "postUrl" TEXT,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "shares" INTEGER NOT NULL DEFAULT 0,
    "saves" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "metricsAt" TIMESTAMP(3),
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creative_assets" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "CreativeKind" NOT NULL DEFAULT 'IMAGE',
    "category" TEXT NOT NULL,
    "clientId" UUID,
    "campaignId" UUID,
    "ownerId" UUID,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 0,
    "currentFileId" UUID,
    "needsClientOk" BOOLEAN NOT NULL DEFAULT false,
    "isBrandAsset" BOOLEAN NOT NULL DEFAULT false,
    "dueDate" DATE,
    "description" TEXT,
    "tags" JSONB,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creative_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creative_files" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "note" TEXT,
    "uploadedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creative_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creative_reviews" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "assetId" UUID,
    "postId" UUID,
    "decision" "ReviewDecision" NOT NULL,
    "comment" TEXT,
    "version" INTEGER,
    "byUserId" UUID,
    "byName" TEXT,
    "byClient" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creative_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agency_members_businessId_idx" ON "agency_members"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "agency_members_businessId_userId_key" ON "agency_members"("businessId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "agency_clients_customerId_key" ON "agency_clients"("customerId");

-- CreateIndex
CREATE INDEX "agency_clients_businessId_status_idx" ON "agency_clients"("businessId", "status");

-- CreateIndex
CREATE INDEX "agency_clients_accountManagerId_idx" ON "agency_clients"("accountManagerId");

-- CreateIndex
CREATE UNIQUE INDEX "agency_clients_businessId_code_key" ON "agency_clients"("businessId", "code");

-- CreateIndex
CREATE INDEX "client_interactions_businessId_idx" ON "client_interactions"("businessId");

-- CreateIndex
CREATE INDEX "client_interactions_clientId_occurredAt_idx" ON "client_interactions"("clientId", "occurredAt");

-- CreateIndex
CREATE INDEX "ad_campaigns_businessId_status_idx" ON "ad_campaigns"("businessId", "status");

-- CreateIndex
CREATE INDEX "ad_campaigns_clientId_idx" ON "ad_campaigns"("clientId");

-- CreateIndex
CREATE INDEX "ad_campaigns_managerId_idx" ON "ad_campaigns"("managerId");

-- CreateIndex
CREATE UNIQUE INDEX "ad_campaigns_businessId_code_key" ON "ad_campaigns"("businessId", "code");

-- CreateIndex
CREATE INDEX "ad_campaign_members_businessId_idx" ON "ad_campaign_members"("businessId");

-- CreateIndex
CREATE INDEX "ad_campaign_members_memberId_idx" ON "ad_campaign_members"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "ad_campaign_members_campaignId_memberId_key" ON "ad_campaign_members"("campaignId", "memberId");

-- CreateIndex
CREATE INDEX "campaign_metrics_businessId_date_idx" ON "campaign_metrics"("businessId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_metrics_campaignId_date_channel_key" ON "campaign_metrics"("campaignId", "date", "channel");

-- CreateIndex
CREATE INDEX "social_accounts_clientId_idx" ON "social_accounts"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "social_accounts_businessId_platform_handle_key" ON "social_accounts"("businessId", "platform", "handle");

-- CreateIndex
CREATE INDEX "social_posts_businessId_scheduledAt_idx" ON "social_posts"("businessId", "scheduledAt");

-- CreateIndex
CREATE INDEX "social_posts_businessId_status_idx" ON "social_posts"("businessId", "status");

-- CreateIndex
CREATE INDEX "social_posts_accountId_idx" ON "social_posts"("accountId");

-- CreateIndex
CREATE INDEX "social_posts_campaignId_idx" ON "social_posts"("campaignId");

-- CreateIndex
CREATE INDEX "creative_assets_businessId_status_idx" ON "creative_assets"("businessId", "status");

-- CreateIndex
CREATE INDEX "creative_assets_clientId_idx" ON "creative_assets"("clientId");

-- CreateIndex
CREATE INDEX "creative_assets_campaignId_idx" ON "creative_assets"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "creative_assets_businessId_code_key" ON "creative_assets"("businessId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "creative_files_storageKey_key" ON "creative_files"("storageKey");

-- CreateIndex
CREATE INDEX "creative_files_businessId_idx" ON "creative_files"("businessId");

-- CreateIndex
CREATE INDEX "creative_files_assetId_version_idx" ON "creative_files"("assetId", "version");

-- CreateIndex
CREATE INDEX "creative_reviews_businessId_idx" ON "creative_reviews"("businessId");

-- CreateIndex
CREATE INDEX "creative_reviews_assetId_idx" ON "creative_reviews"("assetId");

-- CreateIndex
CREATE INDEX "creative_reviews_postId_idx" ON "creative_reviews"("postId");

-- CreateIndex
CREATE INDEX "projects_campaignId_idx" ON "projects"("campaignId");

-- CreateIndex
CREATE INDEX "tasks_campaignId_idx" ON "tasks"("campaignId");

-- CreateIndex
CREATE INDEX "expenses_campaignId_idx" ON "expenses"("campaignId");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ad_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ad_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ad_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_members" ADD CONSTRAINT "agency_members_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_members" ADD CONSTRAINT "agency_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_members" ADD CONSTRAINT "agency_members_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_clients" ADD CONSTRAINT "agency_clients_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_clients" ADD CONSTRAINT "agency_clients_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_clients" ADD CONSTRAINT "agency_clients_accountManagerId_fkey" FOREIGN KEY ("accountManagerId") REFERENCES "agency_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_interactions" ADD CONSTRAINT "client_interactions_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_interactions" ADD CONSTRAINT "client_interactions_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "agency_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_campaigns" ADD CONSTRAINT "ad_campaigns_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_campaigns" ADD CONSTRAINT "ad_campaigns_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "agency_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_campaigns" ADD CONSTRAINT "ad_campaigns_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "agency_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_campaign_members" ADD CONSTRAINT "ad_campaign_members_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_campaign_members" ADD CONSTRAINT "ad_campaign_members_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ad_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_campaign_members" ADD CONSTRAINT "ad_campaign_members_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "agency_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_metrics" ADD CONSTRAINT "campaign_metrics_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_metrics" ADD CONSTRAINT "campaign_metrics_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ad_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "agency_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ad_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "creative_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "agency_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_assets" ADD CONSTRAINT "creative_assets_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_assets" ADD CONSTRAINT "creative_assets_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "agency_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_assets" ADD CONSTRAINT "creative_assets_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ad_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_assets" ADD CONSTRAINT "creative_assets_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "agency_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_files" ADD CONSTRAINT "creative_files_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_files" ADD CONSTRAINT "creative_files_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "creative_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_reviews" ADD CONSTRAINT "creative_reviews_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_reviews" ADD CONSTRAINT "creative_reviews_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "creative_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creative_reviews" ADD CONSTRAINT "creative_reviews_postId_fkey" FOREIGN KEY ("postId") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

