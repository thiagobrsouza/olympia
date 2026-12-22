CREATE TABLE "food_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"meal" text NOT NULL,
	"food_id" uuid,
	"food_name" text NOT NULL,
	"unit" text NOT NULL,
	"quantity" numeric(8, 2) NOT NULL,
	"kcal" numeric(8, 2) NOT NULL,
	"protein_g" numeric(8, 2) NOT NULL,
	"carbs_g" numeric(8, 2) NOT NULL,
	"fat_g" numeric(8, 2) NOT NULL,
	"fiber_g" numeric(8, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_logs_meal_check" CHECK ("food_logs"."meal" in ('breakfast', 'lunch', 'snack', 'dinner', 'supper')),
	CONSTRAINT "food_logs_unit_check" CHECK ("food_logs"."unit" in ('g', 'ml')),
	CONSTRAINT "food_logs_quantity_check" CHECK ("food_logs"."quantity" > 0 and "food_logs"."quantity" <= 5000),
	CONSTRAINT "food_logs_nutrients_check" CHECK ("food_logs"."kcal" >= 0 and "food_logs"."protein_g" >= 0 and "food_logs"."carbs_g" >= 0 and "food_logs"."fat_g" >= 0 and ("food_logs"."fiber_g" is null or "food_logs"."fiber_g" >= 0))
);
--> statement-breakpoint
CREATE TABLE "meal_template_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meal_template_id" uuid NOT NULL,
	"food_id" uuid,
	"food_name" text NOT NULL,
	"quantity" numeric(8, 2) NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "meal_template_items_quantity_check" CHECK ("meal_template_items"."quantity" > 0 and "meal_template_items"."quantity" <= 5000)
);
--> statement-breakpoint
CREATE TABLE "meal_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "water_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"amount_ml" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "water_logs_amount_check" CHECK ("water_logs"."amount_ml" > 0 and "water_logs"."amount_ml" <= 5000)
);
--> statement-breakpoint
ALTER TABLE "food_logs" ADD CONSTRAINT "food_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_logs" ADD CONSTRAINT "food_logs_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_template_items" ADD CONSTRAINT "meal_template_items_meal_template_id_meal_templates_id_fk" FOREIGN KEY ("meal_template_id") REFERENCES "public"."meal_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_template_items" ADD CONSTRAINT "meal_template_items_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_templates" ADD CONSTRAINT "meal_templates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_logs" ADD CONSTRAINT "water_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_logs_user_id_date_idx" ON "food_logs" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "food_logs_food_id_idx" ON "food_logs" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "meal_template_items_template_idx" ON "meal_template_items" USING btree ("meal_template_id","position");--> statement-breakpoint
CREATE INDEX "meal_template_items_food_id_idx" ON "meal_template_items" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "meal_templates_user_id_idx" ON "meal_templates" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "water_logs_user_id_date_idx" ON "water_logs" USING btree ("user_id","date");