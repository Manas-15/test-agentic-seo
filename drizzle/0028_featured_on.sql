CREATE TABLE "featured_on" (
	"id" text PRIMARY KEY NOT NULL,
	"href" text NOT NULL,
	"img_src" text NOT NULL,
	"alt" text DEFAULT '' NOT NULL,
	"rel" text DEFAULT 'noopener' NOT NULL,
	"width" integer DEFAULT 320 NOT NULL,
	"height" integer DEFAULT 88 NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "featured_on_active_position" ON "featured_on" USING btree ("active","position");