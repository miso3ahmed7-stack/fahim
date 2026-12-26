CREATE TABLE "attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam_id" uuid NOT NULL,
	"answers" jsonb NOT NULL,
	"score" real NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "concept_lines" (
	"concept_id" uuid NOT NULL,
	"line_id" uuid NOT NULL,
	CONSTRAINT "concept_lines_concept_id_line_id_pk" PRIMARY KEY("concept_id","line_id")
);
--> statement-breakpoint
CREATE TABLE "concepts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lecture_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"arabic" text NOT NULL,
	"meaning" text NOT NULL,
	"learn" text NOT NULL,
	CONSTRAINT "concepts_lectureId_position_unique" UNIQUE("lecture_id","position")
);
--> statement-breakpoint
CREATE TABLE "exams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lecture_id" uuid NOT NULL,
	"title" text NOT NULL,
	"questions" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "point_lines" (
	"point_id" uuid NOT NULL,
	"line_id" uuid NOT NULL,
	CONSTRAINT "point_lines_point_id_line_id_pk" PRIMARY KEY("point_id","line_id")
);
--> statement-breakpoint
CREATE TABLE "points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"section_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"body" text[] NOT NULL,
	"extra_origin" text,
	"extra_text" text,
	"again" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "points_sectionId_position_unique" UNIQUE("section_id","position")
);
--> statement-breakpoint
CREATE TABLE "relations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lecture_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"from" text NOT NULL,
	"verb" text NOT NULL,
	"to" text NOT NULL,
	"why" text NOT NULL,
	"origin" text NOT NULL,
	"line_id" uuid
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lecture_id" uuid NOT NULL,
	"job" text NOT NULL,
	"section_id" uuid,
	"status" text DEFAULT 'running' NOT NULL,
	"step" text DEFAULT '' NOT NULL,
	"done" integer DEFAULT 0 NOT NULL,
	"total" integer DEFAULT 1 NOT NULL,
	"problem" text,
	"model" text DEFAULT '' NOT NULL,
	"cost" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lecture_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"goal" text NOT NULL,
	"slides" integer[] NOT NULL,
	"explained" boolean DEFAULT false NOT NULL,
	"understood_at" timestamp with time zone,
	"turns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"clips" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "sections_lectureId_number_unique" UNIQUE("lecture_id","number")
);
--> statement-breakpoint
CREATE TABLE "steps" (
	"lecture_id" uuid NOT NULL,
	"key" text NOT NULL,
	"output" jsonb NOT NULL,
	CONSTRAINT "steps_lecture_id_key_pk" PRIMARY KEY("lecture_id","key")
);
--> statement-breakpoint
ALTER TABLE "lectures" ADD COLUMN "summary" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "lectures" ADD COLUMN "comparisons" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_lines" ADD CONSTRAINT "concept_lines_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_lines" ADD CONSTRAINT "concept_lines_line_id_source_lines_id_fk" FOREIGN KEY ("line_id") REFERENCES "public"."source_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concepts" ADD CONSTRAINT "concepts_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_lines" ADD CONSTRAINT "point_lines_point_id_points_id_fk" FOREIGN KEY ("point_id") REFERENCES "public"."points"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_lines" ADD CONSTRAINT "point_lines_line_id_source_lines_id_fk" FOREIGN KEY ("line_id") REFERENCES "public"."source_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points" ADD CONSTRAINT "points_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relations" ADD CONSTRAINT "relations_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relations" ADD CONSTRAINT "relations_line_id_source_lines_id_fk" FOREIGN KEY ("line_id") REFERENCES "public"."source_lines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sections" ADD CONSTRAINT "sections_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steps" ADD CONSTRAINT "steps_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attempts_exam_id_index" ON "attempts" USING btree ("exam_id");--> statement-breakpoint
CREATE INDEX "exams_lecture_id_index" ON "exams" USING btree ("lecture_id");--> statement-breakpoint
CREATE INDEX "relations_lecture_id_index" ON "relations" USING btree ("lecture_id");--> statement-breakpoint
CREATE INDEX "runs_lecture_id_created_at_index" ON "runs" USING btree ("lecture_id","created_at");