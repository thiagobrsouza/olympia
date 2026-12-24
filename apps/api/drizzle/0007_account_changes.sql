ALTER TABLE "email_tokens" DROP CONSTRAINT "email_tokens_kind_check";--> statement-breakpoint
ALTER TABLE "email_tokens" ADD COLUMN "new_email" "citext";--> statement-breakpoint
ALTER TABLE "email_tokens" ADD CONSTRAINT "email_tokens_kind_check" CHECK ("email_tokens"."kind" in ('verify_email', 'reset_password', 'change_email'));