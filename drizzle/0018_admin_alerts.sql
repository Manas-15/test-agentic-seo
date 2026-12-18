CREATE TABLE "admin_alerts" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"severity" text NOT NULL,
	"site_id" text,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"emailed_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "admin_alerts_key" ON "admin_alerts" USING btree ("key");