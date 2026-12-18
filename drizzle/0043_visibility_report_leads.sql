CREATE TABLE IF NOT EXISTS "visibility_report_leads" (
	"id" text PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"email" text NOT NULL,
	"origin" text NOT NULL,
	"domain" text NOT NULL,
	"visitor_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "visibility_report_leads" ADD COLUMN IF NOT EXISTS "domain" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "visibility_report_leads" ADD COLUMN IF NOT EXISTS "visitor_hash" text NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "visibility_report_leads_domain" ON "visibility_report_leads" USING btree ("domain","visitor_hash");
