-- Preserve all existing content, publication status and revisions.
CREATE TYPE "ResourceCategory" AS ENUM ('general', 'guides', 'frontend', 'backend');
ALTER TABLE "Resource" ADD COLUMN "category" "ResourceCategory" NOT NULL DEFAULT 'general';
