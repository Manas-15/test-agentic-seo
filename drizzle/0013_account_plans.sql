ALTER TABLE "users" ADD COLUMN "plan" text DEFAULT 'free' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "site_limit_override" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "web_search_override" boolean;