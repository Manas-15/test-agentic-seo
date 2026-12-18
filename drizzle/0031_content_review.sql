ALTER TABLE "pages" ADD COLUMN "content_score" integer;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "content_review" jsonb;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "content_reviewed_at" timestamp with time zone;