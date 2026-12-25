import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { Lecture, LectureDetails, UploadResult } from '@fahim/contracts';
import { connect, lectures, LOCAL_USER, prepare, users, type Database } from '@fahim/database';
import { foldersIn, loadSettings, startDatabase, type LocalDatabase } from '@fahim/local-runtime';
import { folderStorage } from '@fahim/storage';
import { writePdf, writePptx } from '../../../packages/ingestion/test/samples.ts';
import { buildApp } from '../src/app.ts';

const home = mkdtempSync(path.join(tmpdir(), 'fahim-api-'));
const file = (name: string) => path.join(home, name);
const headers = { host: 'localhost:4000' };

// PostgreSQL refuses to run as root, which only happens inside some containers.
describe.skipIf(process.getuid?.() === 0)('lectures, over the real database', () => {
  let local: LocalDatabase;
  let database: Database;
  let app: ReturnType<typeof buildApp>;
  const start = () => buildApp({ database, library: { db: database.db, storage: folderStorage(file('files')) } });

  beforeAll(async () => {
    const folders = foldersIn(home);
    local = await startDatabase(folders, await loadSettings(folders));
    database = connect(local.address, () => {});
    await prepare(database);
    await prepare(database); // a second start changes nothing
    app = start();
  }, 60_000);
  afterAll(async () => {
    await app.close();
    await database.close();
    await local.stop();
  }, 30_000);

  const get = (url: string) => app.inject({ url: `/api/v1${url}`, headers });
  const upload = (names: string[], subject = '', content?: Buffer) => {
    const form = new FormData();
    form.set('subject', subject);
    for (const name of names) form.append('files', new Blob([new Uint8Array(content ?? readFileSync(file(name)))]), name);
    return app.inject({ method: 'POST', url: '/api/v1/lectures', headers, payload: form });
  };
  const finished = async (id: string) => {
    for (let i = 0; i < 100; i++) {
      const lecture = Lecture.parse((await get(`/lectures/${id}/status`)).json());
      if (lecture.status !== 'reading') return lecture;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('still reading');
  };

  test('a lecture is uploaded, read, opened again, changed and deleted', async () => {
    writePdf(file('Stress_incontinence.pdf'), [['Stress incontinence', 'Leakage on effort'], ['Treatment', 'Pelvic floor training']]);
    const sent = await upload(['Stress_incontinence.pdf'], 'Women Health');
    expect(sent.statusCode).toBe(201);
    const { lecture } = UploadResult.parse(sent.json());
    expect(lecture.title).toBe('Stress incontinence');
    expect(await finished(lecture.id)).toMatchObject({ status: 'ready', unitCount: 2, unitsDone: 2, coverUnit: 1 });

    const details = LectureDetails.parse((await get(`/lectures/${lecture.id}`)).json());
    expect(details.units[1]?.lines.map((l) => l.text)).toEqual(['Treatment', 'Pelvic floor training']);
    expect(details.units[1]?.picture).toEqual({ width: 1600, height: 1200 });
    const picture = await get(`/lectures/${lecture.id}/units/2/picture?size=small`);
    expect([picture.statusCode, picture.headers['content-type']]).toEqual([200, 'image/webp']);
    expect((await get(`/lectures/${lecture.id}/units/3/picture`)).statusCode).toBe(404);

    const again = UploadResult.parse((await upload(['Stress_incontinence.pdf'])).json());
    expect([again.existing, again.lecture.id]).toEqual([true, lecture.id]);

    const url = `/api/v1/lectures/${lecture.id}`;
    const changed = await app.inject({ method: 'PATCH', url, headers, payload: { title: 'SUI', subject: '', lastUnit: 2 } });
    expect(changed.json()).toMatchObject({ title: 'SUI', subjectId: null, lastUnit: 2 });
    expect((await app.inject({ method: 'PATCH', url, headers, payload: { title: '' } })).statusCode).toBe(400);

    expect((await app.inject({ method: 'DELETE', url, headers })).statusCode).toBe(204);
    expect((await get(`/lectures/${lecture.id}`)).statusCode).toBe(404);
    expect(await folderStorage(file('files')).has(`${lecture.id}/original/0.pdf`)).toBe(false);
  });
  test('a subject keeps its exam date, and two cannot share a name', async () => {
    writePdf(file('b.pdf'), [['Fractures of the femur neck']]);
    writePdf(file('c.pdf'), [['Fractures of the tibia shaft']]);
    await upload(['b.pdf'], 'Ortho');
    await upload(['c.pdf'], 'Neuro');
    const all = (await get('/subjects')).json() as { id: string; name: string }[];
    const ortho = all.find((s) => s.name === 'Ortho');
    const patch = (payload: object) => app.inject({ method: 'PATCH', url: `/api/v1/subjects/${ortho?.id}`, headers, payload });
    expect((await patch({ examOn: '2027-01-03' })).json()).toMatchObject({ examOn: '2027-01-03' });
    expect((await patch({ name: 'Neuro' })).statusCode).toBe(409);
  });
  test('wrong files are refused with a reason, and leave nothing behind', async () => {
    const wrong = await upload(['song.mp3'], '', Buffer.from('x'));
    expect([wrong.statusCode, wrong.json().error.code]).toEqual([400, 'wrong_type']);
    expect((await upload(['a.pdf', 'b.pdf'], '', Buffer.from('x'))).json().error.code).toBe('mixed_files');
    expect((await upload([])).json().error.code).toBe('no_file');
    const broken = UploadResult.parse((await upload(['broken.pdf'], '', Buffer.from('not a pdf'))).json());
    expect(await finished(broken.lecture.id)).toMatchObject({ status: 'failed', problem: 'damaged' });
    expect((await app.inject({ method: 'POST', url: `/api/v1/lectures/${broken.lecture.id}/reading`, headers })).statusCode).toBe(200);
    expect(await finished(broken.lecture.id)).toMatchObject({ status: 'failed' });
  });
  test('reading goes on after the app is closed in the middle', async () => {
    writePptx(file('long.pptx'), Array.from({ length: 30 }, (_, i) => ({ text: [`Slide number ${i} about muscles`] })));
    const { lecture } = UploadResult.parse((await upload(['long.pptx'])).json());
    await app.close();
    app = start();
    expect(await finished(lecture.id)).toMatchObject({ status: 'ready', unitCount: 30, unitsDone: 30 });
    expect(LectureDetails.parse((await get(`/lectures/${lecture.id}`)).json()).units).toHaveLength(30);
  }, 60_000);
  test("another user's lecture looks as if it does not exist", async () => {
    const other = LOCAL_USER.replace(/1$/, '2');
    await database.db.insert(users).values({ id: other });
    const [theirs] = await database.db.insert(lectures).values({ userId: other, title: 'Private', status: 'ready' }).returning({ id: lectures.id });
    const url = `/lectures/${theirs?.id}`;
    expect((await get(url)).statusCode).toBe(404);
    expect((await get(`${url}/units/1/picture`)).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/v1${url}`, headers })).statusCode).toBe(404);
    expect((await get('/lectures')).body).not.toContain('Private');
  });
});
