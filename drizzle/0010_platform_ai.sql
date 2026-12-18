CREATE TABLE "platform_ai" (
	"id" text PRIMARY KEY NOT NULL,
	"ai_config" jsonb,
	"ai_secrets" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
