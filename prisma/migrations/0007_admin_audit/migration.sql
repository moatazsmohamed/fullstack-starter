-- Add an audit trail without changing existing content or storing request data.
CREATE TYPE "AdminAuditAction" AS ENUM ('product_deleted', 'resource_archived', 'resource_deleted');
CREATE TABLE "AdminAudit" (
    "id" TEXT NOT NULL,
    "action" "AdminAuditAction" NOT NULL,
    "targetId" VARCHAR(128) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminAudit_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AdminAudit_occurredAt_idx" ON "AdminAudit"("occurredAt");
