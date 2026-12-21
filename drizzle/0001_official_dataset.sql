ALTER TABLE "users" ALTER COLUMN "default_budget" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "restaurants" ADD COLUMN "is_open" boolean DEFAULT true NOT NULL;