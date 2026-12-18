CREATE TABLE "publications" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"ticket_id" text NOT NULL,
	"article_id" text NOT NULL,
	"article_version" integer DEFAULT 1 NOT NULL,
	"target" text NOT NULL,
	"mode" text NOT NULL,
	"action" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"remote_id" text,
	"remote_url" text,
	"edit_url" text,
	"error" text,
	"notes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "publications" ADD CONSTRAINT "publications_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publications" ADD CONSTRAINT "publications_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "publications_site_created" ON "publications" USING btree ("site_id","created_at");--> statement-breakpoint
CREATE INDEX "publications_ticket" ON "publications" USING btree ("ticket_id");