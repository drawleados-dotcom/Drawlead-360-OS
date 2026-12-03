-- Unique registration URL per new workspace: {app}/Boss/{NNN}/{business-slug}.
-- Additive. Existing workspaces keep NULL (new registrations only).

-- Numbering source; nextval is atomic, so concurrent signups never share a number.
CREATE SEQUENCE "workspace_url_seq" START 1;

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "workspaceNo" INTEGER,
ADD COLUMN     "workspaceUrl" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "accounts_workspaceNo_key" ON "accounts"("workspaceNo");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_workspaceUrl_key" ON "accounts"("workspaceUrl");
