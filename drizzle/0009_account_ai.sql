ALTER TABLE "users" ADD COLUMN "ai_config" jsonb;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ai_secrets" text DEFAULT '' NOT NULL;