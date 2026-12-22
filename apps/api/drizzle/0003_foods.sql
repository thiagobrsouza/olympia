CREATE TABLE "foods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid,
	"name" text NOT NULL,
	"search_name" text NOT NULL,
	"category" text,
	"source" text NOT NULL,
	"source_code" text,
	"unit" text DEFAULT 'g' NOT NULL,
	"serving_size" numeric(8, 2) DEFAULT 100 NOT NULL,
	"kcal_100" numeric(8, 2) NOT NULL,
	"protein_100" numeric(8, 2) NOT NULL,
	"carbs_100" numeric(8, 2) NOT NULL,
	"fat_100" numeric(8, 2) NOT NULL,
	"fiber_100" numeric(8, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "foods_source_check" CHECK ("foods"."source" in ('taco', 'user')),
	CONSTRAINT "foods_owner_source_check" CHECK (("foods"."source" = 'taco') = ("foods"."owner_id" is null)),
	CONSTRAINT "foods_category_check" CHECK ("foods"."category" in ('fruits', 'tubers_grains', 'prepared_carbs', 'proteins_eggs', 'dairy')),
	CONSTRAINT "foods_unit_check" CHECK ("foods"."unit" in ('g', 'ml')),
	CONSTRAINT "foods_nutrients_check" CHECK ("foods"."serving_size" > 0 and "foods"."kcal_100" >= 0 and "foods"."protein_100" >= 0 and "foods"."carbs_100" >= 0 and "foods"."fat_100" >= 0 and ("foods"."fiber_100" is null or "foods"."fiber_100" >= 0))
);
--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "foods_owner_id_idx" ON "foods" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "foods_category_idx" ON "foods" USING btree ("category");--> statement-breakpoint
CREATE INDEX "foods_search_name_trgm_idx" ON "foods" USING gin ("search_name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "foods_taco_code_unique" ON "foods" USING btree ("source_code") WHERE "foods"."source" = 'taco';