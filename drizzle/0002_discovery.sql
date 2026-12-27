CREATE TABLE "sync_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adapter" text NOT NULL,
	"board" text NOT NULL,
	"ok" boolean NOT NULL,
	"problem" text,
	"listed" integer DEFAULT 0 NOT NULL,
	"stored" integer DEFAULT 0 NOT NULL,
	"closed" integer DEFAULT 0 NOT NULL,
	"took_ms" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "platform" text DEFAULT 'company' NOT NULL;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "via" text DEFAULT 'feed' NOT NULL;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "apply_url" text;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "text_kind" text DEFAULT 'full' NOT NULL;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "verification" text DEFAULT 'verified' NOT NULL;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "deadline" date;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "duplicate_of" uuid;--> statement-breakpoint
CREATE INDEX "sync_log_created_at_index" ON "sync_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "sync_log_adapter_board_created_at_index" ON "sync_log" USING btree ("adapter","board","created_at");--> statement-breakpoint
ALTER TABLE "postings" ADD CONSTRAINT "postings_duplicate_of_postings_id_fk" FOREIGN KEY ("duplicate_of") REFERENCES "public"."postings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "postings_duplicate_of_index" ON "postings" USING btree ("duplicate_of");--> statement-breakpoint
CREATE INDEX "postings_platform_index" ON "postings" USING btree ("platform");--> statement-breakpoint
UPDATE "postings" SET "platform" = "adapter", "apply_url" = "url", "verified_at" = "last_seen_at" WHERE "adapter" IN ('greenhouse', 'lever', 'ashby', 'smartrecruiters');
