ALTER TABLE "pages" ADD COLUMN "meta_description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "h1" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "word_count" integer;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "http_status" integer;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "seo_score" integer;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "seo_issues" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "audited_at" timestamp with time zone;