-- Preserve visibility for all preexisting resources and legacy clients.
CREATE TYPE "ResourceStatus" AS ENUM ('published', 'draft', 'archived');
ALTER TABLE "Resource" ADD COLUMN "status" "ResourceStatus" NOT NULL DEFAULT 'published';
