CREATE TYPE "public"."priority" AS ENUM('critical', 'high', 'medium', 'low');--> statement-breakpoint
CREATE TYPE "public"."run_state" AS ENUM('in_progress', 'completed', 'aborted');--> statement-breakpoint
CREATE TYPE "public"."sprint_state" AS ENUM('planned', 'active', 'completed');--> statement-breakpoint
CREATE TYPE "public"."step_outcome" AS ENUM('passed', 'failed');--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"epic_seq" integer DEFAULT 0 NOT NULL,
	"requirement_seq" integer DEFAULT 0 NOT NULL,
	"test_case_seq" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_key_unique" UNIQUE("key"),
	CONSTRAINT "projects_key_format" CHECK ("projects"."key" ~ '^[A-Z][A-Z0-9]{1,9}$'),
	CONSTRAINT "projects_name_not_blank" CHECK (btrim("projects"."name") <> ''),
	CONSTRAINT "projects_counters_not_negative" CHECK ("projects"."epic_seq" >= 0 AND "projects"."requirement_seq" >= 0 AND "projects"."test_case_seq" >= 0)
);
--> statement-breakpoint
CREATE TABLE "acceptance_criteria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requirement_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "acceptance_criteria_requirement_position_unique" UNIQUE("requirement_id","position"),
	CONSTRAINT "acceptance_criteria_text_not_blank" CHECK (btrim("acceptance_criteria"."text") <> '')
);
--> statement-breakpoint
CREATE TABLE "epics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"priority" "priority" DEFAULT 'medium' NOT NULL,
	"position" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "epics_project_key_unique" UNIQUE("project_id","key"),
	CONSTRAINT "epics_project_position_unique" UNIQUE("project_id","position"),
	CONSTRAINT "epics_id_project_unique" UNIQUE("id","project_id"),
	CONSTRAINT "epics_title_not_blank" CHECK (btrim("epics"."title") <> '')
);
--> statement-breakpoint
CREATE TABLE "requirements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"epic_id" uuid NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"priority" "priority" DEFAULT 'medium' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "requirements_project_key_unique" UNIQUE("project_id","key"),
	CONSTRAINT "requirements_id_project_unique" UNIQUE("id","project_id"),
	CONSTRAINT "requirements_title_not_blank" CHECK (btrim("requirements"."title") <> '')
);
--> statement-breakpoint
CREATE TABLE "requirement_tests" (
	"project_id" uuid NOT NULL,
	"requirement_id" uuid NOT NULL,
	"test_case_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "requirement_tests_pk" PRIMARY KEY("requirement_id","test_case_id")
);
--> statement-breakpoint
CREATE TABLE "test_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"preconditions" text DEFAULT '' NOT NULL,
	"priority" "priority" DEFAULT 'medium' NOT NULL,
	"copied_from_id" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "test_cases_project_key_unique" UNIQUE("project_id","key"),
	CONSTRAINT "test_cases_id_project_unique" UNIQUE("id","project_id"),
	CONSTRAINT "test_cases_title_not_blank" CHECK (btrim("test_cases"."title") <> '')
);
--> statement-breakpoint
CREATE TABLE "test_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"test_case_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"action" text NOT NULL,
	"expected_result" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "test_steps_test_case_position_unique" UNIQUE("test_case_id","position"),
	CONSTRAINT "test_steps_action_not_blank" CHECK (btrim("test_steps"."action") <> ''),
	CONSTRAINT "test_steps_expected_not_blank" CHECK (btrim("test_steps"."expected_result") <> '')
);
--> statement-breakpoint
CREATE TABLE "sprint_requirements" (
	"project_id" uuid NOT NULL,
	"sprint_id" uuid NOT NULL,
	"requirement_id" uuid NOT NULL,
	"sprint_completed" boolean DEFAULT false NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sprint_requirements_pk" PRIMARY KEY("sprint_id","requirement_id")
);
--> statement-breakpoint
CREATE TABLE "sprints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"goal" text DEFAULT '' NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"state" "sprint_state" DEFAULT 'planned' NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"is_completed" boolean GENERATED ALWAYS AS (state = 'completed') STORED NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sprints_id_project_unique" UNIQUE("id","project_id"),
	CONSTRAINT "sprints_id_completed_unique" UNIQUE("id","is_completed"),
	CONSTRAINT "sprints_name_not_blank" CHECK (btrim("sprints"."name") <> ''),
	CONSTRAINT "sprints_dates_in_order" CHECK ("sprints"."end_date" >= "sprints"."start_date"),
	CONSTRAINT "sprints_state_timestamps" CHECK (("sprints"."state" = 'planned' AND "sprints"."started_at" IS NULL AND "sprints"."completed_at" IS NULL)
        OR ("sprints"."state" = 'active' AND "sprints"."started_at" IS NOT NULL AND "sprints"."completed_at" IS NULL)
        OR ("sprints"."state" = 'completed' AND "sprints"."started_at" IS NOT NULL AND "sprints"."completed_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "step_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"step_id" uuid,
	"position" integer NOT NULL,
	"action_snapshot" text NOT NULL,
	"expected_snapshot" text NOT NULL,
	"outcome" "step_outcome",
	"actual_result" text DEFAULT '' NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"recorded_by" text,
	"recorded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "step_results_run_position_unique" UNIQUE("run_id","position"),
	CONSTRAINT "step_results_recorded_together" CHECK (("step_results"."outcome" IS NULL AND "step_results"."recorded_at" IS NULL AND "step_results"."recorded_by" IS NULL)
        OR ("step_results"."outcome" IS NOT NULL AND "step_results"."recorded_at" IS NOT NULL AND coalesce(btrim("step_results"."recorded_by"), '') <> '')),
	CONSTRAINT "step_results_failed_needs_actual_result" CHECK ("step_results"."outcome" IS DISTINCT FROM 'failed' OR btrim("step_results"."actual_result") <> '')
);
--> statement-breakpoint
CREATE TABLE "test_run_requirements" (
	"project_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"requirement_id" uuid NOT NULL,
	CONSTRAINT "test_run_requirements_pk" PRIMARY KEY("run_id","requirement_id")
);
--> statement-breakpoint
CREATE TABLE "test_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"test_case_id" uuid NOT NULL,
	"sprint_id" uuid,
	"state" "run_state" DEFAULT 'in_progress' NOT NULL,
	"executed_by" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "test_runs_id_project_unique" UNIQUE("id","project_id"),
	CONSTRAINT "test_runs_executed_by_not_blank" CHECK (btrim("test_runs"."executed_by") <> ''),
	CONSTRAINT "test_runs_finished_iff_not_in_progress" CHECK (("test_runs"."state" = 'in_progress') = ("test_runs"."finished_at" IS NULL)),
	CONSTRAINT "test_runs_finished_after_start" CHECK ("test_runs"."finished_at" IS NULL OR "test_runs"."finished_at" >= "test_runs"."started_at")
);
--> statement-breakpoint
ALTER TABLE "acceptance_criteria" ADD CONSTRAINT "acceptance_criteria_requirement_id_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."requirements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epics" ADD CONSTRAINT "epics_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_epic_same_project_fk" FOREIGN KEY ("epic_id","project_id") REFERENCES "public"."epics"("id","project_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirement_tests" ADD CONSTRAINT "requirement_tests_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirement_tests" ADD CONSTRAINT "requirement_tests_requirement_same_project_fk" FOREIGN KEY ("requirement_id","project_id") REFERENCES "public"."requirements"("id","project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirement_tests" ADD CONSTRAINT "requirement_tests_test_case_same_project_fk" FOREIGN KEY ("test_case_id","project_id") REFERENCES "public"."test_cases"("id","project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_cases" ADD CONSTRAINT "test_cases_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_cases" ADD CONSTRAINT "test_cases_copied_from_id_test_cases_id_fk" FOREIGN KEY ("copied_from_id") REFERENCES "public"."test_cases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_steps" ADD CONSTRAINT "test_steps_test_case_id_test_cases_id_fk" FOREIGN KEY ("test_case_id") REFERENCES "public"."test_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprint_requirements" ADD CONSTRAINT "sprint_requirements_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprint_requirements" ADD CONSTRAINT "sprint_requirements_sprint_same_project_fk" FOREIGN KEY ("sprint_id","project_id") REFERENCES "public"."sprints"("id","project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprint_requirements" ADD CONSTRAINT "sprint_requirements_sprint_completed_fk" FOREIGN KEY ("sprint_id","sprint_completed") REFERENCES "public"."sprints"("id","is_completed") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "sprint_requirements" ADD CONSTRAINT "sprint_requirements_requirement_same_project_fk" FOREIGN KEY ("requirement_id","project_id") REFERENCES "public"."requirements"("id","project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "step_results" ADD CONSTRAINT "step_results_run_id_test_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."test_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "step_results" ADD CONSTRAINT "step_results_step_id_test_steps_id_fk" FOREIGN KEY ("step_id") REFERENCES "public"."test_steps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_run_requirements" ADD CONSTRAINT "test_run_requirements_run_same_project_fk" FOREIGN KEY ("run_id","project_id") REFERENCES "public"."test_runs"("id","project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_run_requirements" ADD CONSTRAINT "test_run_requirements_requirement_same_project_fk" FOREIGN KEY ("requirement_id","project_id") REFERENCES "public"."requirements"("id","project_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_test_case_same_project_fk" FOREIGN KEY ("test_case_id","project_id") REFERENCES "public"."test_cases"("id","project_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_sprint_same_project_fk" FOREIGN KEY ("sprint_id","project_id") REFERENCES "public"."sprints"("id","project_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "requirements_epic_idx" ON "requirements" USING btree ("epic_id");--> statement-breakpoint
CREATE INDEX "requirements_project_priority_idx" ON "requirements" USING btree ("project_id","priority");--> statement-breakpoint
CREATE INDEX "requirement_tests_test_case_idx" ON "requirement_tests" USING btree ("test_case_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sprint_requirements_one_open_sprint" ON "sprint_requirements" USING btree ("requirement_id") WHERE "sprint_requirements"."sprint_completed" = false;--> statement-breakpoint
CREATE INDEX "sprint_requirements_requirement_idx" ON "sprint_requirements" USING btree ("requirement_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sprints_one_active_per_project" ON "sprints" USING btree ("project_id") WHERE "sprints"."state" = 'active';--> statement-breakpoint
CREATE INDEX "sprints_project_state_idx" ON "sprints" USING btree ("project_id","state");--> statement-breakpoint
CREATE INDEX "step_results_step_idx" ON "step_results" USING btree ("step_id");--> statement-breakpoint
CREATE INDEX "test_run_requirements_requirement_idx" ON "test_run_requirements" USING btree ("requirement_id");--> statement-breakpoint
CREATE INDEX "test_runs_test_case_started_idx" ON "test_runs" USING btree ("test_case_id","started_at");--> statement-breakpoint
CREATE INDEX "test_runs_sprint_idx" ON "test_runs" USING btree ("sprint_id");--> statement-breakpoint
CREATE INDEX "test_runs_project_started_idx" ON "test_runs" USING btree ("project_id","started_at");