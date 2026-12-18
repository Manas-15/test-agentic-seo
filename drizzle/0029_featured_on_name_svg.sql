ALTER TABLE "featured_on" ALTER COLUMN "rel" SET DEFAULT 'noopener noreferrer';--> statement-breakpoint
ALTER TABLE "featured_on" ALTER COLUMN "width" SET DEFAULT 120;--> statement-breakpoint
ALTER TABLE "featured_on" ALTER COLUMN "height" SET DEFAULT 40;--> statement-breakpoint
ALTER TABLE "featured_on" ADD COLUMN "name" text DEFAULT '' NOT NULL;