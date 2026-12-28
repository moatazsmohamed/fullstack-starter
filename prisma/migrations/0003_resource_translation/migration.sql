-- Add nullable translations without rewriting existing Arabic titles/descriptions.
ALTER TABLE "Resource" ADD COLUMN "titleEn" TEXT, ADD COLUMN "descriptionEn" TEXT;
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_english_pair"
CHECK (("titleEn" IS NULL AND "descriptionEn" IS NULL) OR
       ("titleEn" IS NOT NULL AND "descriptionEn" IS NOT NULL AND
        length(trim("titleEn")) > 0 AND length(trim("descriptionEn")) > 0));
