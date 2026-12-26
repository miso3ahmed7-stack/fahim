// Every read and change of subjects and lectures. Each one names its user, so nobody can reach another's lectures.
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Lecture, LectureChange, LectureDetails, LectureUnit, Subject, SubjectChange } from '@fahim/contracts';
import { lectureFiles, lectures, sections, sourceLines, sourceUnits, subjects, type Db } from '@fahim/database';
import { notFound } from '../errors.ts';

export interface StoredFile { name: string; size: number; sha256: string; key: string }

const LECTURE = {
  id: lectures.id,
  title: lectures.title,
  subjectId: lectures.subjectId,
  status: lectures.status,
  problem: lectures.problem,
  unitCount: lectures.unitCount,
  unitsDone: lectures.unitsDone,
  lastUnit: lectures.lastUnit,
  sections: sql<number>`(select count(*)::int from ${sections} s where s.lecture_id = ${lectures}.id and s.explained)`,
  understood: sql<number>`(select count(*)::int from ${sections} s where s.lecture_id = ${lectures}.id and s.understood_at is not null)`,
  coverUnit: sql<number | null>`(select min(u.number) from ${sourceUnits} u where u.lecture_id = ${lectures}.id and u.width is not null)`,
};
const SUBJECT = { id: subjects.id, name: subjects.name, examOn: subjects.examOn };

export function libraryStore(db: Db, userId: string) {
  const mine = (id: string) => and(eq(lectures.id, id), eq(lectures.userId, userId));

  async function subjectNamed(name: string): Promise<string | null> {
    if (!name) return null;
    await db.insert(subjects).values({ userId, name }).onConflictDoNothing();
    const [found] = await db.select({ id: subjects.id }).from(subjects).where(and(eq(subjects.userId, userId), eq(subjects.name, name)));
    return found?.id ?? null;
  }
  async function lecture(id: string): Promise<Lecture> {
    const [found] = await db.select(LECTURE).from(lectures).where(mine(id));
    if (!found) throw notFound();
    return found;
  }

  return {
    lecture,
    subjects: (): Promise<Subject[]> => db.select(SUBJECT).from(subjects).where(eq(subjects.userId, userId)).orderBy(asc(subjects.name)),
    lectures: (): Promise<Lecture[]> => db.select(LECTURE).from(lectures).where(eq(lectures.userId, userId)).orderBy(desc(lectures.openedAt)),

    async changeSubject(id: string, change: SubjectChange): Promise<Subject> {
      const owned = and(eq(subjects.id, id), eq(subjects.userId, userId));
      const [found] = Object.keys(change).length ? await db.update(subjects).set(change).where(owned).returning(SUBJECT) : await db.select(SUBJECT).from(subjects).where(owned);
      if (!found) throw notFound();
      return found;
    },

    async details(id: string): Promise<LectureDetails> {
      const found = await lecture(id);
      const units = await db.select().from(sourceUnits).where(eq(sourceUnits.lectureId, id)).orderBy(asc(sourceUnits.number));
      const lines = units.length ? await db.select().from(sourceLines).where(inArray(sourceLines.unitId, units.map((u) => u.id))).orderBy(asc(sourceLines.position)) : [];
      const byUnit = Map.groupBy(lines, (l) => l.unitId);
      return {
        ...found,
        units: units.map((u) => ({
          number: u.number,
          kind: u.kind as LectureUnit['kind'],
          quality: u.quality as LectureUnit['quality'],
          picture: u.width && u.height ? { width: u.width, height: u.height } : null,
          lines: (byUnit.get(u.id) ?? []).map((l) => ({ text: l.text, origin: l.origin as 'page' | 'notes' | 'figure' })),
        })),
      };
    },

    /** The lecture that already holds exactly these files, in this order. */
    async withSameFiles(files: StoredFile[]): Promise<string | null> {
      const wanted = files.map((f) => f.sha256).join();
      const all = sql<string>`string_agg(${lectureFiles.sha256}, ',' order by ${lectureFiles.position})`;
      const [found] = await db
        .select({ id: lectures.id })
        .from(lectures)
        .innerJoin(lectureFiles, eq(lectureFiles.lectureId, lectures.id))
        .where(and(eq(lectures.userId, userId), sql`${lectures.status} <> 'failed'`))
        .groupBy(lectures.id)
        .having(sql`${all} = ${wanted}`)
        .limit(1);
      return found?.id ?? null;
    },

    async create(id: string, title: string, subject: string, files: StoredFile[]) {
      const subjectId = await subjectNamed(subject);
      await db.transaction(async (tx) => {
        await tx.insert(lectures).values({ id, userId, title, subjectId });
        await tx.insert(lectureFiles).values(files.map((f, position) => ({ ...f, lectureId: id, position })));
      });
    },

    async change(id: string, { title, subject, lastUnit }: LectureChange): Promise<Lecture> {
      const subjectId = subject === undefined ? undefined : await subjectNamed(subject);
      const openedAt = lastUnit === undefined ? undefined : new Date();
      if ([title, subjectId, lastUnit].some((v) => v !== undefined)) await db.update(lectures).set({ title, subjectId, lastUnit, openedAt }).where(mine(id));
      return lecture(id);
    },

    /** Marks a lecture that failed to be read again. */
    async readAgain(id: string) {
      const [found] = await db.update(lectures).set({ status: 'reading', problem: null, unitsDone: 0, restarts: 0 }).where(and(mine(id), eq(lectures.status, 'failed'))).returning({ id: lectures.id });
      if (!found) throw notFound();
    },
    async remove(id: string) {
      const [found] = await db.delete(lectures).where(mine(id)).returning({ id: lectures.id });
      if (!found) throw notFound();
    },
  };
}
