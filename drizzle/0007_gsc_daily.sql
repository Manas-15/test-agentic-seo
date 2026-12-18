CREATE TABLE "gsc_daily" (
	"site_id" text NOT NULL,
	"date" text NOT NULL,
	"page" text DEFAULT '' NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"impressions" integer DEFAULT 0 NOT NULL,
	"ctr" real DEFAULT 0 NOT NULL,
	"position" real
);
--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "last_gsc_daily_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "gsc_daily" ADD CONSTRAINT "gsc_daily_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gsc_daily_site_date_page" ON "gsc_daily" USING btree ("site_id","date","page");--> statement-breakpoint
CREATE INDEX "gsc_daily_site_page" ON "gsc_daily" USING btree ("site_id","page");