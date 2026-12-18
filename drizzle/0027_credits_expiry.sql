ALTER TABLE "users" ADD COLUMN "credits_expire_at" timestamp with time zone DEFAULT now() + interval '7 days';--> statement-breakpoint
-- Only Free accounts have a 7-day window. Paid and internal accounts never expire.
UPDATE "users" SET "credits_expire_at" = NULL WHERE "plan" <> 'free';
