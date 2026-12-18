CREATE TABLE "ai_prompt_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"prompt_id" text NOT NULL,
	"engine" text NOT NULL,
	"model" text DEFAULT '' NOT NULL,
	"mentioned" boolean DEFAULT false NOT NULL,
	"cited" boolean DEFAULT false NOT NULL,
	"cited_urls" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cited_domains" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"competitors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"answer_excerpt" text DEFAULT '' NOT NULL,
	"error" text,
	"job_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_prompts" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"prompt" text NOT NULL,
	"topic" text DEFAULT '' NOT NULL,
	"keyword" text DEFAULT '' NOT NULL,
	"stage" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'ai' NOT NULL,
	"demand" integer,
	"demand_source" text DEFAULT '' NOT NULL,
	"mapped_url" text,
	"mapped_ticket_id" text,
	"match_score" integer,
	"action" text,
	"match_reason" text DEFAULT '' NOT NULL,
	"gap_ticket_id" text,
	"active" boolean DEFAULT true NOT NULL,
	"last_checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "last_prompts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ai_prompt_checks" ADD CONSTRAINT "ai_prompt_checks_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_prompt_checks" ADD CONSTRAINT "ai_prompt_checks_prompt_id_ai_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."ai_prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_prompts" ADD CONSTRAINT "ai_prompts_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_prompt_checks_prompt" ON "ai_prompt_checks" USING btree ("prompt_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_prompts_site" ON "ai_prompts" USING btree ("site_id");