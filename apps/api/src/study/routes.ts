import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { z } from 'zod';
import { AiError } from '@fahim/ai';
import { ExamAnswers, ExamOrder, type Exam, type ExamResult, type Study } from '@fahim/contracts';
import { attempts, exams, lectures, LOCAL_USER, points, sections, type Db, type StoredAnswer } from '@fahim/database';
import { explainAgain, gradeEssays, lectureText } from '@fahim/engines';
import type { Storage } from '@fahim/storage';
import { notFound, Refused } from '../errors.ts';
import { libraryStore } from '../library/store.ts';
import type { SettingsFile } from '../settings/settings.ts';
import { ownedPoint, ownedSection, slidesOf, studyOf } from './map.ts';
import { clipKey, needsAnalysis, type Worker } from './worker.ts';

const Id = z.object({ id: z.uuid() });
const ClipNumber = Id.extend({ clip: z.coerce.number().int().min(0) });
const PROBLEMS: Record<string, string> = {
  key: 'المفتاح مبقاش شغال. راجعه من الإعدادات.',
  credit: 'الرصيد أو الحد المجاني خلص.',
  busy: 'خدمة الـAI مشغولة. جرّب كمان شوية.',
  offline: 'مفيش نت، أو الخدمة مش بترد.',
  local: 'الموديل المحلي وقف. اقفل فاهم وافتحه، وجرّب تاني.',
};

export function studyRoutes(app: FastifyInstance, db: Db, storage: Storage, settings: SettingsFile, worker: Worker) {
  const store = libraryStore(db, LOCAL_USER);
  const lectureId = async (params: unknown) => (await store.lecture(Id.parse(params).id)).id;
  const section = async (params: unknown) => {
    const found = await ownedSection(db, LOCAL_USER, Id.parse(params).id);
    if (!found) throw notFound();
    return found.section;
  };
  const ownedExam = async (params: unknown) => {
    const [found] = await db.select({ exam: exams }).from(exams).innerJoin(lectures, eq(lectures.id, exams.lectureId)).where(and(eq(exams.id, Id.parse(params).id), eq(lectures.userId, LOCAL_USER)));
    if (!found) throw notFound();
    return found.exam;
  };
  /** An AI problem while the student waits becomes an answer they can act on. */
  const said = (error: unknown): never => {
    if (error instanceof AiError) throw new Refused(502, 'ai_failed', PROBLEMS[error.problem] ?? 'الـAI مردش صح. جرّب تاني.');
    throw error;
  };

  app.get('/api/v1/lectures/:id/study', async (request): Promise<Study> => studyOf(db, await lectureId(request.params)));
  app.get('/api/v1/lectures/:id/analysis/estimate', async (request) => {
    const { slides } = await slidesOf(db, await lectureId(request.params));
    const lines = slides.flatMap((s) => s.lines);
    return settings.estimate({ slides: slides.length, pictures: slides.filter((s) => s.hasPicture).length, letters: lines.reduce((n, l) => n + l.text.length + 8, 0), lines: lines.length });
  });
  app.post('/api/v1/lectures/:id/analysis', async (request, reply) => {
    const lecture = await store.lecture(Id.parse(request.params).id);
    if (lecture.status !== 'ready') throw new Refused(409, 'not_ready', 'استنى لما المحاضرة تخلص قراية.');
    return reply.code(202).send({ id: await worker.analyse(lecture.id) });
  });
  app.delete('/api/v1/lectures/:id/runs', async (request, reply) => {
    await worker.halt(await lectureId(request.params));
    return reply.code(204).send();
  });

  app.patch('/api/v1/sections/:id', async (request, reply) => {
    const { understood } = z.object({ understood: z.boolean() }).parse(request.body);
    await db.update(sections).set({ understoodAt: understood ? new Date() : null }).where(eq(sections.id, (await section(request.params)).id));
    return reply.code(204).send();
  });
  app.post('/api/v1/sections/:id/dialogue', async (request, reply) => reply.code(202).send({ id: await worker.talk(await section(request.params)) }));
  app.get('/api/v1/sections/:id/clips/:clip', async (request, reply) => {
    const { clip } = ClipNumber.parse(request.params);
    const found = await section(request.params);
    if (!found.clips[clip]) throw notFound();
    const file = storage.localPath(clipKey(found.lectureId, found.id, clip));
    const { size } = await stat(file);
    // Players ask for a part of the file when the listener jumps.
    const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = Number(range?.[1] ?? 0);
    const end = Math.min(size - 1, range?.[2] ? Number(range[2]) : size - 1);
    if (start > end) return reply.code(416).header('content-range', `bytes */${size}`).send();
    if (range) reply.code(206).header('content-range', `bytes ${start}-${end}/${size}`);
    return reply.type('audio/wav').header('accept-ranges', 'bytes').header('content-length', end - start + 1).header('cache-control', 'no-store').send(createReadStream(file, { start, end }));
  });

  app.post('/api/v1/points/:id/again', async (request) => {
    const { note } = z.object({ note: z.string().trim().max(500) }).parse(request.body);
    const found = await ownedPoint(db, LOCAL_USER, Id.parse(request.params).id);
    if (!found) throw notFound();
    const { point } = found;
    const { slides } = await slidesOf(db, found.lectureId);
    const study = await studyOf(db, found.lectureId);
    const wanted = new Set(study.sections.flatMap((s) => s.points).find((p) => p.id === point.id)?.lines);
    const { ai } = await settings.ai();
    const { data } = await explainAgain(ai, { context: lectureText(found.title, slides), title: point.title, old: [...point.body, ...point.again.flat()], lines: slides.flatMap((s) => s.lines).filter((l) => wanted.has(l.id)), note }).catch(said);
    await db.update(points).set({ again: [...point.again, data.body] }).where(eq(points.id, point.id));
    return { body: data.body };
  });

  app.post('/api/v1/lectures/:id/exams', async (request, reply) => {
    const id = await lectureId(request.params);
    const order = ExamOrder.parse(request.body);
    const part = order.sectionId ? await section({ id: order.sectionId }) : null;
    if (part && part.lectureId !== id) throw notFound();
    const [any] = await db.select({ id: sections.id }).from(sections).where(eq(sections.lectureId, id)).limit(1);
    if (!any) throw needsAnalysis();
    return reply.code(202).send({ id: await worker.exam(id, order, part) });
  });
  app.get('/api/v1/exams/:id', async (request): Promise<Exam> => {
    const exam = await ownedExam(request.params);
    return { id: exam.id, lectureId: exam.lectureId, title: exam.title, questions: exam.questions.map((q) => ({ kind: q.kind, skill: q.skill, text: q.text, options: q.options.map((o) => o.text) })) };
  });
  app.post('/api/v1/exams/:id/attempts', async (request): Promise<ExamResult> => {
    const exam = await ownedExam(request.params);
    const { answers } = ExamAnswers.parse(request.body);
    const given = exam.questions.map((_, i) => answers[i] ?? { choice: null, written: '' });
    const essays = exam.questions.flatMap((q, i) => (q.kind === 'essay' && given[i]?.written.trim() ? [{ i, text: q.text, answer: q.answer, marks: q.marks, written: given[i].written }] : []));
    const grades = essays.length ? await gradeEssays((await settings.ai()).ai, essays, () => {}).catch(said) : [];
    const gradeOf = new Map(essays.map((e, n) => [e.i, grades[n]]));
    const marked = exam.questions.map((q, i): StoredAnswer => {
      const { choice, written } = given[i] ?? { choice: null, written: '' };
      if (q.kind === 'mcq') return { choice, written: '', score: choice !== null && choice === q.correct ? 1 : 0, feedback: '' };
      return { choice: null, written, score: gradeOf.get(i)?.score ?? 0, feedback: gradeOf.get(i)?.feedback ?? '' };
    });
    const score = marked.reduce((n, a) => n + a.score, 0);
    await db.insert(attempts).values({ examId: exam.id, answers: marked, score: score / exam.questions.length });
    return { score, total: exam.questions.length, questions: exam.questions.map((q, i) => ({ text: q.text, topic: q.topic, options: q.options, correct: q.correct, answer: q.answer, why: q.why, line: q.line, ...(marked[i] as StoredAnswer) })) };
  });
}
