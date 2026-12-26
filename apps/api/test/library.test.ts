import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { Exam, ExamResult, Lecture, LectureDetails, Settings, Study, UploadResult } from '@fahim/contracts';
import { connect, lectures, LOCAL_USER, prepare, users, type Database } from '@fahim/database';
import { foldersIn, loadSettings, startDatabase, type LocalDatabase } from '@fahim/local-runtime';
import { folderStorage } from '@fahim/storage';
import { writePdf, writePptx } from '../../../packages/ingestion/test/samples.ts';
import { buildApp } from '../src/app.ts';
import { testSettings } from './support/settings.ts';

const home = mkdtempSync(path.join(tmpdir(), 'fahim-api-'));
const file = (name: string) => path.join(home, name);
const headers = { host: 'localhost:4000' };

// PostgreSQL refuses to run as root, which only happens inside some containers.
describe.skipIf(process.getuid?.() === 0)('lectures, over the real database', () => {
  let local: LocalDatabase;
  let database: Database;
  let app: ReturnType<typeof buildApp>;
  const start = () => buildApp({ database, library: { db: database.db, storage: folderStorage(file('files')), settings: testSettings(file('ai.json')) } });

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
  test('a lecture is analysed, talked about and examined, and stopping never repeats finished work', async () => {
    writePptx(file('study.pptx'), Array.from({ length: 20 }, (_, i) => ({ text: [`Topic ${i}`, `Fact number ${i} about the pelvic floor`] })));
    const { lecture } = UploadResult.parse((await upload(['study.pptx'])).json());
    await finished(lecture.id);
    const url = `/api/v1/lectures/${lecture.id}`;
    const post = (path: string, payload: object = {}) => app.inject({ method: 'POST', url: `/api/v1${path}`, headers, payload });
    const study = async () => Study.parse((await get(`/lectures/${lecture.id}/study`)).json());
    const settled = async () => { for (let i = 0; i < 200; i++) { const s = await study(); if (s.runs.every((r) => r.status !== 'running')) return s; await new Promise((r) => setTimeout(r, 50)); } throw new Error('still running'); };
    expect((await post(`/lectures/${lecture.id}/exams`, { sectionId: null, mcq: 4, essay: 0, level: 'mixed' })).json().error.code).toBe('not_analysed');

    process.env.FAKE_AI_DELAY = '60';
    const [first, second] = await Promise.all([post(`/lectures/${lecture.id}/analysis`), post(`/lectures/${lecture.id}/analysis`)]);
    expect(first.json()).toEqual(second.json());
    for (let i = 0; i < 200 && !(await study()).sections.some((s) => s.explained); i++) await new Promise((r) => setTimeout(r, 20));
    expect((await app.inject({ method: 'DELETE', url: `${url}/runs`, headers })).statusCode).toBe(204);
    process.env.FAKE_AI_DELAY = '1';
    const stopped = await settled();
    const kept = stopped.sections.filter((s) => s.explained);
    expect(stopped.runs[0]?.status).toBe('stopped');
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(stopped.sections.length);

    await post(`/lectures/${lecture.id}/analysis`);
    const done = await settled();
    expect(done.runs[0]).toMatchObject({ status: 'done' });
    expect(done.sections.every((s) => s.explained && s.missed.length === 0)).toBe(true);
    expect(done.sections.flatMap((s) => s.slides)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(done.sections[0]?.points[0]?.id).toBe(kept[0]?.points[0]?.id); // the finished part was not written again
    expect((done.runs[0]?.cost ?? 1) + (done.runs[1]?.cost ?? 0)).toBeLessThan(0.24);
    expect(LectureDetails.parse((await get(`/lectures/${lecture.id}`)).json()).units[0]?.lines.at(-1)?.origin).toBe('figure');

    const section = done.sections[1];
    const again = await post(`/points/${section?.points[0]?.id}/again`, { note: 'مش فاهم' });
    expect(again.json().body).toHaveLength(1);
    await app.inject({ method: 'PATCH', url: `/api/v1/sections/${section?.id}`, headers, payload: { understood: true } });
    await post(`/sections/${section?.id}/dialogue`);
    const heard = (await settled()).sections[1];
    expect(heard?.understood).toBe(true);
    expect(heard?.clips.at(-1)?.to).toBe((heard?.turns.length ?? 0) - 1);
    const clip = await app.inject({ url: `/api/v1/sections/${section?.id}/clips/0`, headers: { ...headers, range: 'bytes=0-3' } });
    expect([clip.statusCode, clip.body, clip.headers['content-range']?.startsWith('bytes 0-3/')]).toEqual([206, 'RIFF', true]);
    expect((await post(`/sections/${section?.id}/dialogue`)).json()).toEqual({ id: null }); // already made

    await post(`/lectures/${lecture.id}/exams`, { sectionId: null, mcq: 6, essay: 1, level: 'hard' });
    const [made] = (await settled()).exams;
    const exam = Exam.parse((await get(`/exams/${made?.id}`)).json());
    expect(exam.questions).toHaveLength(7);
    expect((await get(`/exams/${made?.id}`)).body).not.toContain('Model answer');
    const right = exam.questions.map((q) => ({ choice: q.kind === 'mcq' ? q.options.findIndex((o) => o.startsWith('Right')) : null, written: q.kind === 'essay' ? 'my answer' : '' }));
    expect(ExamResult.parse((await post(`/exams/${made?.id}/attempts`, { answers: right })).json())).toMatchObject({ score: 6.5, total: 7 });
    expect((await study()).exams[0]?.best).toBeCloseTo(6.5 / 7, 5);
    expect((await app.inject({ method: 'DELETE', url, headers })).statusCode).toBe(204);
  }, 60_000);
  test('keys are never sent back', async () => {
    expect(Settings.parse((await get('/settings')).json())).toMatchObject({ provider: 'local', ready: true });
    writeFileSync(file('ai.json'), JSON.stringify({ provider: 'gemini', claudeKey: 'sk-test-abcdWXYZ' }));
    const shown = await get('/settings');
    // Gemini has no key, so the AI on this computer answers.
    expect(Settings.parse(shown.json())).toMatchObject({ provider: 'local', claudeKey: '…WXYZ', geminiKey: null });
    expect(shown.body).not.toContain('abcd');
  });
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
