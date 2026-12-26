ALTER TYPE "public"."application_stage" ADD VALUE 'prepared' BEFORE 'submitted';--> statement-breakpoint
ALTER TYPE "public"."application_stage" ADD VALUE 'screening' BEFORE 'assessment';--> statement-breakpoint
CREATE TABLE "cv_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"cv_version_id" uuid NOT NULL,
	"content" jsonb NOT NULL,
	"template" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dismissed_postings" (
	"user_id" uuid NOT NULL,
	"posting_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dismissed_postings_user_id_posting_id_pk" PRIMARY KEY("user_id","posting_id")
);
--> statement-breakpoint
CREATE TABLE "postings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adapter" text NOT NULL,
	"board" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"company" text NOT NULL,
	"location" text,
	"countries" text[] DEFAULT '{}'::text[] NOT NULL,
	"employment_type" text,
	"department" text,
	"url" text NOT NULL,
	"description" text NOT NULL,
	"posted_on" date,
	"sponsorship" jsonb NOT NULL,
	"requirements" jsonb,
	"dedupe_key" text NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "preparation_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"template" text NOT NULL,
	"with_cover_letter" boolean DEFAULT false NOT NULL,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "preparation_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"preparation_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "preparations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"application_id" uuid,
	"cv_version_id" uuid,
	"status" text DEFAULT 'queued' NOT NULL,
	"cover_letter" text,
	"cover_letter_engine" "engine",
	"note" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL,
	"started_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_checks" (
	"adapter" text NOT NULL,
	"board" text NOT NULL,
	"company" text NOT NULL,
	"ok" boolean NOT NULL,
	"problem" text,
	"open_roles" integer DEFAULT 0 NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "source_checks_adapter_board_pk" PRIMARY KEY("adapter","board")
);
--> statement-breakpoint
ALTER TABLE "cv_versions" ADD COLUMN "template" text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "posting_id" uuid;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "sponsorship" jsonb;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "nationality" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "target_countries" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "experience_years" integer;--> statement-breakpoint
ALTER TABLE "cv_revisions" ADD CONSTRAINT "cv_revisions_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cv_revisions" ADD CONSTRAINT "cv_revisions_cv_version_id_cv_versions_id_fk" FOREIGN KEY ("cv_version_id") REFERENCES "public"."cv_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dismissed_postings" ADD CONSTRAINT "dismissed_postings_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dismissed_postings" ADD CONSTRAINT "dismissed_postings_posting_id_postings_id_fk" FOREIGN KEY ("posting_id") REFERENCES "public"."postings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_batches" ADD CONSTRAINT "preparation_batches_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_events" ADD CONSTRAINT "preparation_events_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_events" ADD CONSTRAINT "preparation_events_preparation_id_preparations_id_fk" FOREIGN KEY ("preparation_id") REFERENCES "public"."preparations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparations" ADD CONSTRAINT "preparations_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparations" ADD CONSTRAINT "preparations_batch_id_preparation_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."preparation_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparations" ADD CONSTRAINT "preparations_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparations" ADD CONSTRAINT "preparations_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparations" ADD CONSTRAINT "preparations_cv_version_id_cv_versions_id_fk" FOREIGN KEY ("cv_version_id") REFERENCES "public"."cv_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cv_revisions_cv_version_id_created_at_index" ON "cv_revisions" USING btree ("cv_version_id","created_at");--> statement-breakpoint
CREATE INDEX "cv_revisions_user_id_index" ON "cv_revisions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "dismissed_postings_posting_id_index" ON "dismissed_postings" USING btree ("posting_id");--> statement-breakpoint
CREATE UNIQUE INDEX "postings_source_idx" ON "postings" USING btree ("adapter","board","external_id");--> statement-breakpoint
CREATE INDEX "postings_closed_at_posted_on_index" ON "postings" USING btree ("closed_at","posted_on");--> statement-breakpoint
CREATE INDEX "postings_dedupe_key_index" ON "postings" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "preparation_batches_user_id_created_at_index" ON "preparation_batches" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "preparation_events_preparation_id_created_at_index" ON "preparation_events" USING btree ("preparation_id","created_at");--> statement-breakpoint
CREATE INDEX "preparation_events_user_id_index" ON "preparation_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "preparations_batch_id_position_index" ON "preparations" USING btree ("batch_id","position");--> statement-breakpoint
CREATE INDEX "preparations_user_id_status_index" ON "preparations" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "preparations_application_id_index" ON "preparations" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "preparations_cv_version_id_index" ON "preparations" USING btree ("cv_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "preparations_open_job_idx" ON "preparations" USING btree ("user_id","job_id") WHERE status in ('queued', 'preparing', 'needs_review', 'approved', 'awaiting_user_submission');--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_posting_id_postings_id_fk" FOREIGN KEY ("posting_id") REFERENCES "public"."postings"("id") ON DELETE set null ON UPDATE no action;