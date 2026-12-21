CREATE TABLE "group_adds" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"guest_name" text NOT NULL,
	"dish_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_links" (
	"code" text PRIMARY KEY NOT NULL,
	"host_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "group_adds" ADD CONSTRAINT "group_adds_code_group_links_code_fk" FOREIGN KEY ("code") REFERENCES "public"."group_links"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_adds" ADD CONSTRAINT "group_adds_dish_id_dishes_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."dishes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_links" ADD CONSTRAINT "group_links_host_id_users_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;