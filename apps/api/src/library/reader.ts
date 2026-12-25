// Reads uploaded lectures in the background, one at a time, and saves the result as it goes.
import { and, asc, eq, sql } from 'drizzle-orm';
import { lectureFiles, lectures, sourceLines, sourceUnits, type Db } from '@fahim/database';
import { openLecture, Unreadable } from '@fahim/ingestion';
import type { Storage } from '@fahim/storage';

export interface Log { warn(details: object, message: string): void; error(details: object, message: string): void }
export const pictureKey = (lectureId: string, unit: number, size: 'large' | 'small') => `${lectureId}/pages/${unit}-${size}.webp`;

export function createReader(db: Db, storage: Storage, log: Log, open: typeof openLecture = openLecture) {
  let queue = Promise.resolve();
  let stopping = false;

  /** False once the lecture was deleted while it was being read. */
  const update = async (id: string, values: Partial<typeof lectures.$inferInsert>) => (await db.update(lectures).set(values).where(eq(lectures.id, id)).returning({ id: lectures.id })).length > 0;

  async function read(id: string) {
    const files = await db.select({ key: lectureFiles.key }).from(lectureFiles).where(eq(lectureFiles.lectureId, id)).orderBy(asc(lectureFiles.position));
    if (!files.length || stopping) return;
    const reading = await open(files.map((f) => storage.localPath(f.key)));
    try {
      const { units } = reading;
      await db.transaction(async (tx) => {
        await tx.delete(sourceUnits).where(eq(sourceUnits.lectureId, id)); // a reading that was cut short starts over
        const saved = await tx.insert(sourceUnits).values(units.map(({ number, kind, quality }) => ({ lectureId: id, number, kind, quality }))).returning({ id: sourceUnits.id, number: sourceUnits.number });
        const idOf = new Map(saved.map((u) => [u.number, u.id]));
        const lines = units.flatMap((u) => u.lines.map((l, position) => ({ unitId: idOf.get(u.number) ?? '', position: position + 1, ...l })));
        for (let i = 0; i < lines.length; i += 1000) await tx.insert(sourceLines).values(lines.slice(i, i + 1000));
        await tx.update(lectures).set({ unitCount: units.length, unitsDone: 0 }).where(eq(lectures.id, id));
      });

      let pictures = 0;
      for (const [i, unit] of units.entries()) {
        if (stopping) return; // it starts again with the server
        const picture = await reading.picture(i).catch((error: Error) => {
          log.warn({ lecture: id, unit: unit.number, reason: error.message }, 'a page has no picture');
          return null;
        });
        if (picture) {
          pictures++;
          await storage.save(pictureKey(id, unit.number, 'large'), picture.large);
          await storage.save(pictureKey(id, unit.number, 'small'), picture.small);
          await db.update(sourceUnits).set({ width: picture.width, height: picture.height }).where(and(eq(sourceUnits.lectureId, id), eq(sourceUnits.number, unit.number)));
        }
        if (!(await update(id, { unitsDone: i + 1 }))) return await storage.remove(id);
      }
      if (!pictures && !units.some((u) => u.lines.length)) throw new Unreadable('damaged');
      await update(id, { status: 'ready' });
    } finally {
      await reading.close();
    }
  }

  const start = (id: string) => {
    queue = queue.then(() => read(id)).catch(async (error: Error) => {
      if (!(error instanceof Unreadable)) log.error({ lecture: id, err: error }, 'a lecture could not be read');
      if (!stopping) await update(id, { status: 'failed', problem: error instanceof Unreadable ? error.problem : 'internal' }).catch(() => {});
    });
  };
  return {
    start,
    /** Picks up lectures that were still being read when the app closed. */
    async resume() {
      const waiting = await db.update(lectures).set({ restarts: sql`${lectures.restarts} + 1` }).where(eq(lectures.status, 'reading')).returning({ id: lectures.id, restarts: lectures.restarts });
      for (const { id, restarts } of waiting) {
        if (restarts > 3) await update(id, { status: 'failed', problem: 'internal' });
        else start(id);
      }
    },
    /** Resolves when everything started so far is finished. */
    idle: () => queue,
    async stop() {
      stopping = true;
      await Promise.race([queue, new Promise((resolve) => setTimeout(resolve, 3000))]); // a PowerPoint file can take minutes, and closing should not
    },
  };
}
export type Reader = ReturnType<typeof createReader>;
