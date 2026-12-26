// Reads and writes the knowledge map and everything built on it. Lines are rows in the database and "4.2" everywhere else.
import { and, asc, desc, eq, inArray, max } from 'drizzle-orm';
import type { Study } from '@fahim/contracts';
import { attempts, conceptLines, concepts, exams, lectures, pointLines, points, relations, runs, sections, sourceLines, sourceUnits, steps, type Db } from '@fahim/database';
import type { Concept, LecturePlan, Line, Point, Relation, SeenSlides, Slide } from '@fahim/engines';

/** The slides with their numbered lines, and the database row behind each number. */
export async function slidesOf(db: Db, lectureId: string) {
  const rows = await db
    .select({ unitId: sourceUnits.id, number: sourceUnits.number, width: sourceUnits.width, lineId: sourceLines.id, position: sourceLines.position, origin: sourceLines.origin, text: sourceLines.text })
    .from(sourceUnits)
    .leftJoin(sourceLines, eq(sourceLines.unitId, sourceUnits.id))
    .where(eq(sourceUnits.lectureId, lectureId))
    .orderBy(asc(sourceUnits.number), asc(sourceLines.position));
  const slides = new Map<number, Slide & { unitId: string; hasPicture: boolean }>();
  const rowOf = new Map<string, string>();
  for (const r of rows) {
    const slide = slides.get(r.number) ?? { unitId: r.unitId, number: r.number, hasPicture: r.width !== null, lines: [] };
    slides.set(r.number, slide);
    if (!r.lineId || r.text === null) continue;
    const id = `${r.number}.${r.position}`;
    slide.lines.push({ id, text: r.text, origin: r.origin as Line['origin'] });
    rowOf.set(id, r.lineId);
  }
  return { slides: [...slides.values()], rowOf, nameOf: new Map([...rowOf].map(([name, row]) => [row, name])) };
}

export const savedSteps = async (db: Db, lectureId: string) => new Map((await db.select().from(steps).where(eq(steps.lectureId, lectureId))).map((s) => [s.key, s.output]));
export const saveStep = (db: Db, lectureId: string, key: string, output: unknown) => db.insert(steps).values({ lectureId, key, output }).onConflictDoUpdate({ target: [steps.lectureId, steps.key], set: { output } });

/** Adds what was read inside the pictures as lines of their own, so they are explained and asked about like any other. */
export async function saveSeen(db: Db, lectureId: string, seen: SeenSlides[]) {
  const { slides, rowOf } = await slidesOf(db, lectureId);
  const bySlide = new Map(slides.map((s) => [s.number, s]));
  await db.transaction(async (tx) => {
    const old = slides.flatMap((s) => s.lines.filter((l) => l.origin === 'figure').map((l) => rowOf.get(l.id) ?? ''));
    if (old.length) await tx.delete(sourceLines).where(inArray(sourceLines.id, old));
    const added = seen.flatMap((s) => s.figures).flatMap((f) => {
      const slide = bySlide.get(f.number);
      if (!slide) return [];
      const last = Math.max(0, ...slide.lines.filter((l) => l.origin !== 'figure').map((l) => Number(l.id.split('.')[1])));
      return f.lines.map((text, i) => ({ unitId: slide.unitId, position: last + i + 1, origin: 'figure', text }));
    });
    if (added.length) await tx.insert(sourceLines).values(added);
    await tx.delete(concepts).where(eq(concepts.lectureId, lectureId));
    const all = mergeConcepts(seen.flatMap((s) => s.concepts));
    if (!all.length) return;
    const saved = await tx.insert(concepts).values(all.map(({ name, arabic, meaning, learn }, position) => ({ lectureId, position, name, arabic, meaning, learn }))).returning({ id: concepts.id, position: concepts.position });
    const links = saved.flatMap((c) => (all[c.position]?.lines ?? []).flatMap((l) => { const lineId = rowOf.get(l); return lineId ? [{ conceptId: c.id, lineId }] : []; }));
    if (links.length) await tx.insert(conceptLines).values(links);
  });
}
/** Neighbouring slides often explain the same thing, and it should be one concept with both proofs. */
export function mergeConcepts(all: Concept[]): Concept[] {
  const out = new Map<string, Concept>();
  for (const c of all) {
    const key = c.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const same = out.get(key);
    if (same) same.lines = [...new Set([...same.lines, ...c.lines])];
    else out.set(key, { ...c });
  }
  return [...out.values()];
}

export async function savePlan(db: Db, lectureId: string, plan: LecturePlan) {
  const { rowOf } = await slidesOf(db, lectureId);
  await db.transaction(async (tx) => {
    await tx.delete(sections).where(eq(sections.lectureId, lectureId));
    await tx.delete(relations).where(eq(relations.lectureId, lectureId));
    await tx.insert(sections).values(plan.sections.map((s, i) => ({ lectureId, number: i + 1, ...s })));
    if (plan.relations.length) await tx.insert(relations).values(plan.relations.map(({ line, ...r }, position) => ({ lectureId, position, ...r, lineId: line ? (rowOf.get(line) ?? null) : null })));
    await tx.update(lectures).set({ summary: plan.summary, comparisons: plan.comparisons }).where(eq(lectures.id, lectureId));
    await tx.insert(steps).values({ lectureId, key: 'plan', output: true }).onConflictDoNothing();
  });
}

export async function savePoints(db: Db, sectionId: string, all: Point[], rowOf: Map<string, string>) {
  await db.transaction(async (tx) => {
    await tx.delete(points).where(eq(points.sectionId, sectionId));
    if (all.length) {
      const saved = await tx.insert(points).values(all.map((p, position) => ({ sectionId, position, title: p.title, kind: p.kind, body: p.body, extraOrigin: p.extra?.origin ?? null, extraText: p.extra?.text ?? null }))).returning({ id: points.id, position: points.position });
      const links = saved.flatMap((p) => (all[p.position]?.lines ?? []).flatMap((l) => { const lineId = rowOf.get(l); return lineId ? [{ pointId: p.id, lineId }] : []; }));
      if (links.length) await tx.insert(pointLines).values(links);
    }
    await tx.update(sections).set({ explained: true }).where(eq(sections.id, sectionId));
  });
}

export async function knowledgeOf(db: Db, lectureId: string, nameOf: Map<string, string>): Promise<{ concepts: Concept[]; relations: Relation[] }> {
  const [found, links, related] = await Promise.all([
    db.select().from(concepts).where(eq(concepts.lectureId, lectureId)).orderBy(asc(concepts.position)),
    db.select({ conceptId: conceptLines.conceptId, lineId: conceptLines.lineId }).from(conceptLines).innerJoin(concepts, eq(concepts.id, conceptLines.conceptId)).where(eq(concepts.lectureId, lectureId)),
    db.select().from(relations).where(eq(relations.lectureId, lectureId)).orderBy(asc(relations.position)),
  ]);
  const lines = Map.groupBy(links, (l) => l.conceptId);
  return {
    concepts: found.map((c) => ({ name: c.name, arabic: c.arabic, meaning: c.meaning, learn: c.learn as Concept['learn'], lines: names(lines.get(c.id) ?? [], nameOf) })),
    relations: related.map((r) => ({ from: r.from, verb: r.verb, to: r.to, why: r.why, origin: r.origin as Relation['origin'], line: r.lineId ? (nameOf.get(r.lineId) ?? null) : null })),
  };
}
const byPlace = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
const names = (rows: { lineId: string }[], nameOf: Map<string, string>) => rows.map((r) => nameOf.get(r.lineId) ?? '').filter(Boolean).sort(byPlace);

/** Everything the study screens show for one lecture. */
export async function studyOf(db: Db, lectureId: string): Promise<Study> {
  const { slides, nameOf } = await slidesOf(db, lectureId);
  const [[lecture], parts, allPoints, links, knowledge, made, jobs] = await Promise.all([
    db.select({ summary: lectures.summary, comparisons: lectures.comparisons }).from(lectures).where(eq(lectures.id, lectureId)),
    db.select().from(sections).where(eq(sections.lectureId, lectureId)).orderBy(asc(sections.number)),
    db.select({ point: points }).from(points).innerJoin(sections, eq(sections.id, points.sectionId)).where(eq(sections.lectureId, lectureId)).orderBy(asc(points.position)),
    db.select({ pointId: pointLines.pointId, lineId: pointLines.lineId }).from(pointLines).innerJoin(points, eq(points.id, pointLines.pointId)).innerJoin(sections, eq(sections.id, points.sectionId)).where(eq(sections.lectureId, lectureId)),
    knowledgeOf(db, lectureId, nameOf),
    db.select({ id: exams.id, title: exams.title, questions: exams.questions, best: max(attempts.score) }).from(exams).leftJoin(attempts, eq(attempts.examId, exams.id)).where(eq(exams.lectureId, lectureId)).groupBy(exams.id).orderBy(desc(exams.createdAt)),
    db.select().from(runs).where(eq(runs.lectureId, lectureId)).orderBy(desc(runs.createdAt)).limit(30),
  ]);
  const linesOf = Map.groupBy(links, (l) => l.pointId);
  const pointsOf = Map.groupBy(allPoints.map((p) => p.point), (p) => p.sectionId);
  const slideLines = new Map(slides.map((s) => [s.number, s.lines.map((l) => l.id)]));
  return {
    sections: parts.map((s) => {
      const mine = (pointsOf.get(s.id) ?? []).map((p) => ({ id: p.id, title: p.title, kind: p.kind as Point['kind'], body: p.body, again: p.again, extra: p.extraText && p.extraOrigin ? { origin: p.extraOrigin as 'inferred' | 'outside', text: p.extraText } : null, lines: names(linesOf.get(p.id) ?? [], nameOf) }));
      const explained = new Set(mine.flatMap((p) => p.lines));
      return { id: s.id, number: s.number, title: s.title, goal: s.goal, slides: s.slides, explained: s.explained, understood: s.understoodAt !== null, points: mine, missed: s.explained ? s.slides.flatMap((n) => slideLines.get(n) ?? []).filter((l) => !explained.has(l)) : [], turns: s.turns, clips: s.clips };
    }),
    ...knowledge,
    comparisons: lecture?.comparisons ?? [],
    summary: lecture?.summary ?? [],
    exams: made.map((e) => ({ id: e.id, title: e.title, questions: e.questions.length, best: e.best })),
    runs: jobs.map((r) => ({ id: r.id, job: r.job as Study['runs'][number]['job'], sectionId: r.sectionId, status: r.status as Study['runs'][number]['status'], step: r.step, done: r.done, total: r.total, problem: r.problem, cost: r.cost })),
  };
}

/** A section or point, only when its lecture belongs to this user. */
export async function ownedSection(db: Db, userId: string, id: string) {
  const [found] = await db.select({ section: sections, title: lectures.title }).from(sections).innerJoin(lectures, eq(lectures.id, sections.lectureId)).where(and(eq(sections.id, id), eq(lectures.userId, userId)));
  return found;
}
export async function ownedPoint(db: Db, userId: string, id: string) {
  const [found] = await db.select({ point: points, lectureId: sections.lectureId, title: lectures.title }).from(points).innerJoin(sections, eq(sections.id, points.sectionId)).innerJoin(lectures, eq(lectures.id, sections.lectureId)).where(and(eq(points.id, id), eq(lectures.userId, userId)));
  return found;
}
