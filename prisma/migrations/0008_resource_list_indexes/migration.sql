-- Candidate #65: one ordered-list B-tree; no data or column changes.
-- Bound lock acquisition and keep the index addition atomic.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE INDEX "Resource_title_slug_status_category_idx" ON "Resource" ("title", "slug", "status", "category");
COMMIT;
