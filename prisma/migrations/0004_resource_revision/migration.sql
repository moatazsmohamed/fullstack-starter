-- Start existing resources at revision zero without replacing their content.
ALTER TABLE "Resource" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_revision_nonnegative" CHECK ("revision" >= 0);
