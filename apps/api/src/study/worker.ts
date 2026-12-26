// Runs the AI jobs in the background. Every finished step is saved at once, so stopping never loses or repeats paid work.
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { AiError, type Usage } from '@fahim/ai';
import type { ExamOrder } from '@fahim/contracts';
import { exams, lectures, runs, sections, type Db } from '@fahim/database';
import { explainSection, lectureText, planLecture, seeSlides, writeDialogue, writeExam, type SeenSlides } from '@fahim/engines';
import { forAi } from '@fahim/ingestion';
import type { Storage } from '@fahim/storage';
import { notFound, Refused } from '../errors.ts';
import { pictureKey, type Log } from '../library/reader.ts';
import type { SettingsFile } from '../settings/settings.ts';
import { knowledgeOf, savedSteps, savePlan, savePoints, saveSeen, saveStep, slidesOf } from './map.ts';

export const clipKey = (lectureId: string, sectionId: string, clip: number) => `${lectureId}/audio/${sectionId}-${clip}.wav`;

interface Job {
  signal: AbortSignal;
  spend(usage: Usage): void;
  progress(step: string, done?: number, total?: number): Promise<void>;
}
type Kind = 'analysis' | 'dialogue' | 'exam';

export function createWorker(db: Db, storage: Storage, settings: SettingsFile, log: Log) {
  const active = new Map<string, { abort: AbortController; done: Promise<void> }>();

  /** Two quick presses on a button are one job. */
  const starting = new Map<string, Promise<string>>();
  function start(...args: Parameters<typeof launch>): Promise<string> {
    const key = args.slice(0, 3).join();
    const begun = starting.get(key) ?? launch(...args).finally(() => starting.delete(key));
    starting.set(key, begun);
    return begun;
  }
  /** Starts a job, or gives back the one that is already doing the same thing. */
  async function launch(lectureId: string, kind: Kind, sectionId: string | null, work: (job: Job, ai: Awaited<ReturnType<SettingsFile['ai']>>['ai']) => Promise<void>): Promise<string> {
    const { ai, model } = await settings.ai();
    const same = and(eq(runs.lectureId, lectureId), eq(runs.job, kind), sectionId ? eq(runs.sectionId, sectionId) : isNull(runs.sectionId), eq(runs.status, 'running'));
    const [running] = await db.select({ id: runs.id }).from(runs).where(same).orderBy(desc(runs.createdAt)).limit(1);
    if (running && active.has(running.id)) return running.id;

    const [run] = await db.insert(runs).values({ lectureId, job: kind, sectionId, model }).returning({ id: runs.id });
    if (!run) throw new Error('the run was not saved');
    const update = (values: Partial<typeof runs.$inferInsert>) => db.update(runs).set(values).where(eq(runs.id, run.id)).then(() => {});
    const abort = new AbortController();
    let cost: number | null = 0;
    const job: Job = {
      signal: abort.signal,
      spend: (usage) => { cost = cost === null || usage.cost === null ? null : cost + usage.cost; },
      progress: (step, done, total) => update({ step, cost, ...(done === undefined ? {} : { done }), ...(total === undefined ? {} : { total }) }),
    };
    const done = work(job, ai).then(
      () => update({ status: 'done', cost, step: '' }),
      async (error: Error) => {
        if (abort.signal.aborted) return update({ status: 'stopped', cost });
        log.error({ run: run.id, job: kind, err: error }, 'an AI job failed');
        await update({ status: 'failed', cost, problem: error instanceof AiError ? error.problem : 'internal' });
      },
    ).catch((error: Error) => log.error({ run: run.id, err: error }, 'a job could not be saved')).finally(() => active.delete(run.id));
    active.set(run.id, { abort, done });
    return run.id;
  }

  const titleOf = async (lectureId: string) => {
    const [found] = await db.select({ title: lectures.title }).from(lectures).where(eq(lectures.id, lectureId));
    if (!found) throw notFound();
    return found.title;
  };

  return {
    analyse: (lectureId: string) =>
      start(lectureId, 'analysis', null, async (job, ai) => {
        const title = await titleOf(lectureId);
        const steps = await savedSteps(db, lectureId);
        let { slides, rowOf } = await slidesOf(db, lectureId);
        const groups = Array.from({ length: Math.ceil(slides.length / ai.slidesAtOnce) }, (_, i) => slides.slice(i * ai.slidesAtOnce, (i + 1) * ai.slidesAtOnce));
        let finished = 0;
        let total = groups.length + 1 + Math.ceil(slides.length / 5);
        await job.progress('بيبص على السلايدات والرسومات', 0, total);

        if (!steps.has('plan')) {
          const seen = await pool(groups, ai.parallel, async (group) => {
            const key = `see-${group[0]?.number}-${group.at(-1)?.number}`;
            const saved = steps.get(key) as SeenSlides | undefined;
            if (saved) { finished++; return saved; }
            const withPictures = await Promise.all(group.map(async (s) => ({ number: s.number, lines: s.lines.filter((l) => l.origin !== 'figure'), picture: s.hasPicture ? await forAi(storage.localPath(pictureKey(lectureId, s.number, 'large'))) : null })));
            const { data, usage } = await seeSlides(ai, withPictures, job.signal);
            job.spend(usage);
            await saveStep(db, lectureId, key, data);
            await job.progress('بيبص على السلايدات والرسومات', ++finished);
            return data;
          });
          await saveSeen(db, lectureId, seen);
          ({ slides, rowOf } = await slidesOf(db, lectureId));
          await job.progress('بيربط المفاهيم ببعضها', groups.length);
          const { data, usage } = await planLecture(ai, title, slides, (await knowledgeOf(db, lectureId, new Map())).concepts, job.signal);
          job.spend(usage);
          await savePlan(db, lectureId, data);
        }

        const parts = await db.select().from(sections).where(eq(sections.lectureId, lectureId)).orderBy(asc(sections.number));
        const context = lectureText(title, slides);
        const left = parts.filter((p) => !p.explained);
        finished = groups.length + 1 + parts.length - left.length;
        total = groups.length + 1 + parts.length;
        const explain = async (part: (typeof parts)[number]) => {
          await job.progress(`بيشرح «${part.title}»`, finished, total);
          const lines = slides.filter((s) => part.slides.includes(s.number)).flatMap((s) => s.lines);
          const { points } = lines.length ? await explainSection(ai, { context, number: part.number, total: parts.length, title: part.title, goal: part.goal, lines }, job.spend, job.signal) : { points: [] };
          await savePoints(db, part.id, points, rowOf);
          await job.progress(`خلص «${part.title}»`, ++finished);
        };
        // The first part alone puts the lecture in the provider's cache. The rest then read it from there at a tenth of the price.
        const [first, ...rest] = left;
        if (first) await explain(first);
        await pool(rest, ai.parallel, explain);
      }),

    /** Writes a section's dialogue and records it. Without a voice key only the words are made, and the computer reads them. */
    talk: async (section: typeof sections.$inferSelect) => {
      const voice = await settings.voice();
      if (section.turns.length && (!voice || section.clips.at(-1)?.to === section.turns.length - 1)) return null;
      return start(section.lectureId, 'dialogue', section.id, async (job, ai) => {
        let { turns } = section;
        if (!turns.length) {
          await job.progress('بيكتب الحوار', 0, voice ? 4 : 1);
          const { slides } = await slidesOf(db, section.lectureId);
          const lines = slides.filter((s) => section.slides.includes(s.number)).flatMap((s) => s.lines);
          turns = await writeDialogue(ai, { context: lectureText(await titleOf(section.lectureId), slides), title: section.title, goal: section.goal, lines }, job.spend, job.signal);
          if (!turns.length) throw new AiError('invalid', 'the dialogue is empty');
          await db.update(sections).set({ turns, clips: [] }).where(eq(sections.id, section.id));
        }
        if (!voice) return;
        const clips = [...section.clips];
        const from = (clips.at(-1)?.to ?? -1) + 1; // carries on after the last clip that was saved
        await job.progress('بيسجّل الصوت', clips.length, clips.length + 1);
        for await (const clip of voice.speak(turns.slice(from), job.signal)) {
          await storage.save(clipKey(section.lectureId, section.id, clips.length), clip.wav);
          clips.push({ from: clip.from + from, to: clip.to + from, seconds: clip.seconds });
          await db.update(sections).set({ clips }).where(eq(sections.id, section.id));
          const share = (clip.to + from + 1) / turns.length;
          await job.progress('بيسجّل الصوت', clips.length, Math.max(clips.length, Math.round(clips.length / share)));
        }
      });
    },

    exam: (lectureId: string, order: ExamOrder, section: typeof sections.$inferSelect | null) =>
      start(lectureId, 'exam', section?.id ?? null, async (job, ai) => {
        await job.progress('بيكتب الأسئلة', 0, 1);
        const title = await titleOf(lectureId);
        const { slides, nameOf } = await slidesOf(db, lectureId);
        const lines = slides.filter((s) => !section || section.slides.includes(s.number)).flatMap((s) => s.lines);
        const knowledge = await knowledgeOf(db, lectureId, nameOf);
        const wanted = new Set(lines.map((l) => l.id));
        const old = await db.select({ questions: exams.questions }).from(exams).where(eq(exams.lectureId, lectureId)).orderBy(desc(exams.createdAt)).limit(5);
        const questions = await writeExam(
          ai,
          { context: lectureText(title, slides), lines, concepts: knowledge.concepts.filter((c) => c.lines.some((l) => wanted.has(l))), relations: knowledge.relations, order, avoid: old.flatMap((e) => e.questions.map((q) => q.text)).slice(0, 80) },
          job.spend,
          job.signal,
        );
        if (!questions.length) throw new AiError('invalid', 'no usable question');
        await db.insert(exams).values({ lectureId, title: section?.title ?? title, questions });
      }),

    /** Stops a lecture's jobs, or everything when the app closes. What is finished stays. */
    async halt(lectureId: string) {
      const mine = await db.select({ id: runs.id }).from(runs).where(and(eq(runs.lectureId, lectureId), eq(runs.status, 'running')));
      await Promise.all(mine.map(({ id }) => { const job = active.get(id); job?.abort.abort(); return job?.done; }));
    },
    /** Jobs that a closed app left behind wait for the student, because going on spends money. */
    tidy: () => db.update(runs).set({ status: 'stopped' }).where(eq(runs.status, 'running')).then(() => {}),
    async stop() {
      for (const { abort } of active.values()) abort.abort();
      await Promise.race([Promise.all([...active.values()].map((a) => a.done)), new Promise((resolve) => setTimeout(resolve, 3000))]);
    },
    idle: () => Promise.all([...active.values()].map((a) => a.done)),
  };
}
export type Worker = ReturnType<typeof createWorker>;

/** Works through a list with a few at a time, and keeps the answers in order. The first failure stops the rest. */
async function pool<T, R>(items: T[], size: number, work: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let next = 0;
  let failed = false;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length && !failed) {
        const i = next++;
        try {
          out[i] = await work(items[i] as T, i);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    }),
  );
  return out;
}
export const needsAnalysis = () => new Refused(409, 'not_analysed', 'حلّل المحاضرة الأول.');
