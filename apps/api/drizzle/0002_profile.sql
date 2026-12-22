CREATE TABLE "check_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"weight_kg_enc" "bytea" NOT NULL,
	"measurements_enc" "bytea",
	"activity_level" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "check_ins_activity_level_check" CHECK (activity_level in ('sedentary', 'light', 'moderate', 'intense', 'very_active'))
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"sex_enc" "bytea" NOT NULL,
	"birth_date_enc" "bytea" NOT NULL,
	"height_cm" integer NOT NULL,
	"activity_level" text NOT NULL,
	"goal" text,
	"onboarding_step" text NOT NULL,
	"targets_mode" text DEFAULT 'auto' NOT NULL,
	"target_kcal" integer,
	"target_protein_g" integer,
	"target_carbs_g" integer,
	"target_fat_g" integer,
	"target_water_ml" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_activity_level_check" CHECK (activity_level in ('sedentary', 'light', 'moderate', 'intense', 'very_active')),
	CONSTRAINT "profiles_goal_check" CHECK ("profiles"."goal" in ('lose', 'maintain', 'gain', 'recomp')),
	CONSTRAINT "profiles_onboarding_step_check" CHECK ("profiles"."onboarding_step" in ('goal', 'targets', 'done')),
	CONSTRAINT "profiles_targets_mode_check" CHECK ("profiles"."targets_mode" in ('auto', 'manual'))
);
--> statement-breakpoint
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "check_ins_user_id_date_idx" ON "check_ins" USING btree ("user_id","date");