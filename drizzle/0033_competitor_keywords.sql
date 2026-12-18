CREATE TABLE "competitor_keywords" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"keyword" text NOT NULL,
	"volume" integer,
	"difficulty" integer,
	"cpc" real,
	"intent" text,
	"kind" text NOT NULL,
	"our_position" integer,
	"our_url" text DEFAULT '' NOT NULL,
	"competitors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"opportunity" integer DEFAULT 0 NOT NULL,
	"ticket_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "competitor_keywords" ADD CONSTRAINT "competitor_keywords_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "competitor_keywords_site_kw" ON "competitor_keywords" USING btree ("site_id","keyword");--> statement-breakpoint
CREATE INDEX "competitor_keywords_site_opp" ON "competitor_keywords" USING btree ("site_id","opportunity");