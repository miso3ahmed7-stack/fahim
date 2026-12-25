import { sql } from 'drizzle-orm';
import { bigint, date, index, integer, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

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
