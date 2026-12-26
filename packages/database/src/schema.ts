import { sql } from 'drizzle-orm';
import { bigint, boolean, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, real, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

export interface StoredComparison { title: string; items: string[]; rows: { point: string; values: string[] }[]; key: string }
export interface StoredTurn { speaker: 'explainer' | 'student'; text: string }
export interface StoredClip { from: number; to: number; seconds: number }
export interface StoredQuestion { kind: 'mcq' | 'essay'; skill: string; topic: string; text: string; options: { text: string; why: string }[]; correct: number | null; answer: string; marks: string[]; why: string; line: string }
export interface StoredAnswer { choice: number | null; written: string; score: number; feedback: string }

const id = () => uuid().primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/** One user for now: the owner of this computer. Everything already belongs to a user, so accounts can be added later. */
export const users = pgTable('users', { id: id(), createdAt: createdAt() });
const owner = () => uuid().notNull().references(() => users.id, { onDelete: 'cascade' });

export const subjects = pgTable('subjects', { id: id(), userId: owner(), name: text().notNull(), examOn: date(), createdAt: createdAt() }, (t) => [unique().on(t.userId, t.name)]);

export const lectureStatus = pgEnum('lecture_status', ['reading', 'ready', 'failed']);
export const lectures = pgTable(
  'lectures',
  {
    id: id(),
    userId: owner(),
    subjectId: uuid().references(() => subjects.id, { onDelete: 'set null' }),
    title: text().notNull(),
    status: lectureStatus().notNull().default('reading'),
    /** Why reading failed: one of the ingestion engine's problems, or `internal`. */
    problem: text(),
    unitCount: integer().notNull().default(0),
    unitsDone: integer().notNull().default(0),
    /** How many times the app started while this lecture was being read. A file that stops the app must not do it forever. */
    restarts: integer().notNull().default(0),
    lastUnit: integer().notNull().default(1),
    createdAt: createdAt(),
    openedAt: createdAt(),
    /** What the whole lecture comes down to. Written with the plan of its sections. */
    summary: jsonb().$type<string[]>().notNull().default([]),
    comparisons: jsonb().$type<StoredComparison[]>().notNull().default([]),
  },
  (t) => [index().on(t.userId, t.openedAt)],
);
const lecture = () => uuid().notNull().references(() => lectures.id, { onDelete: 'cascade' });

export const lectureFiles = pgTable(
  'lecture_files',
  { id: id(), lectureId: lecture(), position: integer().notNull(), name: text().notNull(), size: bigint({ mode: 'number' }).notNull(), sha256: text().notNull(), key: text().notNull() },
  (t) => [unique().on(t.lectureId, t.position), index().on(t.sha256)],
);

/** A slide, page or photo. */
export const sourceUnits = pgTable(
  'source_units',
  { id: id(), lectureId: lecture(), number: integer().notNull(), kind: text().notNull(), quality: text().notNull(), width: integer(), height: integer() },
  (t) => [unique().on(t.lectureId, t.number)],
);
/** Every line is a row of its own, because each explanation and question will point at the lines it came from. */
export const sourceLines = pgTable(
  'source_lines',
  { id: id(), unitId: uuid().notNull().references(() => sourceUnits.id, { onDelete: 'cascade' }), position: integer().notNull(), origin: text().notNull(), text: text().notNull() },
  (t) => [unique().on(t.unitId, t.position)],
);

const line = () => uuid().notNull().references(() => sourceLines.id, { onDelete: 'cascade' });

/** The knowledge map: what the lecture teaches, how it connects, and the lines that prove it. */
export const concepts = pgTable('concepts', { id: id(), lectureId: lecture(), position: integer().notNull(), name: text().notNull(), arabic: text().notNull(), meaning: text().notNull(), learn: text().notNull() }, (t) => [unique().on(t.lectureId, t.position)]);
export const conceptLines = pgTable('concept_lines', { conceptId: uuid().notNull().references(() => concepts.id, { onDelete: 'cascade' }), lineId: line() }, (t) => [primaryKey({ columns: [t.conceptId, t.lineId] })]);
export const relations = pgTable('relations', { id: id(), lectureId: lecture(), position: integer().notNull(), from: text().notNull(), verb: text().notNull(), to: text().notNull(), why: text().notNull(), origin: text().notNull(), lineId: uuid().references(() => sourceLines.id, { onDelete: 'set null' }) }, (t) => [index().on(t.lectureId)]);

export const sections = pgTable(
  'sections',
  { id: id(), lectureId: lecture(), number: integer().notNull(), title: text().notNull(), goal: text().notNull(), slides: integer().array().notNull(), explained: boolean().notNull().default(false), understoodAt: timestamp({ withTimezone: true }), turns: jsonb().$type<StoredTurn[]>().notNull().default([]), clips: jsonb().$type<StoredClip[]>().notNull().default([]) },
  (t) => [unique().on(t.lectureId, t.number)],
);
export const points = pgTable(
  'points',
  { id: id(), sectionId: uuid().notNull().references(() => sections.id, { onDelete: 'cascade' }), position: integer().notNull(), title: text().notNull(), kind: text().notNull(), body: text().array().notNull(), extraOrigin: text(), extraText: text(), /** Later explanations of the same point, from other angles. */ again: jsonb().$type<string[][]>().notNull().default([]) },
  (t) => [unique().on(t.sectionId, t.position)],
);
export const pointLines = pgTable('point_lines', { pointId: uuid().notNull().references(() => points.id, { onDelete: 'cascade' }), lineId: line() }, (t) => [primaryKey({ columns: [t.pointId, t.lineId] })]);

export const exams = pgTable('exams', { id: id(), lectureId: lecture(), title: text().notNull(), questions: jsonb().$type<StoredQuestion[]>().notNull(), createdAt: createdAt() }, (t) => [index().on(t.lectureId)]);
export const attempts = pgTable('attempts', { id: id(), examId: uuid().notNull().references(() => exams.id, { onDelete: 'cascade' }), answers: jsonb().$type<StoredAnswer[]>().notNull(), score: real().notNull(), createdAt: createdAt() }, (t) => [index().on(t.examId)]);

/** One job given to an AI: analysing a lecture, a dialogue with its voice, or an exam. */
export const runs = pgTable(
  'runs',
  { id: id(), lectureId: lecture(), job: text().notNull(), sectionId: uuid().references(() => sections.id, { onDelete: 'cascade' }), status: text().notNull().default('running'), step: text().notNull().default(''), done: integer().notNull().default(0), total: integer().notNull().default(1), problem: text(), model: text().notNull().default(''), /** Dollars spent so far. Null on a free plan. */ cost: real(), createdAt: createdAt() },
  (t) => [index().on(t.lectureId, t.createdAt)],
);
/** Finished steps of an analysis. A run that stopped reads them instead of paying for them again. */
export const steps = pgTable('steps', { lectureId: lecture(), key: text().notNull(), output: jsonb().notNull() }, (t) => [primaryKey({ columns: [t.lectureId, t.key] })]);
