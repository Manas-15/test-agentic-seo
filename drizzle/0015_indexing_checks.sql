CREATE TABLE "indexing_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"url" text NOT NULL,
	"verdict" text DEFAULT '' NOT NULL,
	"coverage_state" text DEFAULT '' NOT NULL,
	"indexing_state" text DEFAULT '' NOT NULL,
	"robots_state" text DEFAULT '' NOT NULL,
	"page_fetch_state" text DEFAULT '' NOT NULL,
	"last_crawl_time" text,
	"category" text DEFAULT 'unknown' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"fix" text DEFAULT '' NOT NULL,
	"ticket_id" text,
	"handed_off_at" timestamp with time zone,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "indexing_checks" ADD CONSTRAINT "indexing_checks_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "indexing_checks_site_url" ON "indexing_checks" USING btree ("site_id","url");