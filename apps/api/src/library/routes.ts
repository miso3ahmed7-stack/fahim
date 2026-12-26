import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { Transform } from 'node:stream';
import multipart from '@fastify/multipart';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { LectureChange, MAX_FILE_BYTES, MAX_PHOTOS, PHOTO_TYPES, SubjectChange, UPLOAD_TYPES, type UploadResult } from '@fahim/contracts';
import { LOCAL_USER, type Db } from '@fahim/database';
import type { Storage } from '@fahim/storage';
import { notFound, Refused } from '../errors.ts';
import { pictureKey, type Reader } from './reader.ts';
import { libraryStore, type StoredFile } from './store.ts';

const Id = z.object({ id: z.uuid() });
const Picture = Id.extend({ number: z.coerce.number().int().min(1) });
const PictureSize = z.object({ size: z.enum(['large', 'small']).default('large') });

const typeOf = (name: string) => path.extname(name).toLowerCase();
const titleOf = (name: string) => path.basename(name, path.extname(name)).replaceAll('_', ' ').replace(/\s+/g, ' ').trim().slice(0, 200);

export function libraryRoutes(app: FastifyInstance, db: Db, storage: Storage, reader: Reader, beforeRemove: (id: string) => Promise<void>) {
  // Accounts will decide this later. Nothing else needs to change then.
  const store = libraryStore(db, LOCAL_USER);
  const idOf = (request: FastifyRequest) => Id.parse(request.params).id;

  void app.register(multipart, { limits: { fileSize: MAX_FILE_BYTES, files: MAX_PHOTOS, fields: 5, fieldSize: 1000 }, throwFileSizeLimit: false });

  app.get('/api/v1/subjects', () => store.subjects());
  app.patch('/api/v1/subjects/:id', (request) =>
    store.changeSubject(idOf(request), SubjectChange.parse(request.body)).catch((error: Error & { cause?: { code?: string } }) => {
      if (error.cause?.code === '23505') throw new Refused(409, 'name_taken', 'فيه مادة تانية بنفس الاسم.');
      throw error;
    }),
  );

  app.get('/api/v1/lectures', () => store.lectures());
  app.get('/api/v1/lectures/:id', (request) => store.details(idOf(request)));
  app.get('/api/v1/lectures/:id/status', (request) => store.lecture(idOf(request)));
  app.patch('/api/v1/lectures/:id', (request) => store.change(idOf(request), LectureChange.parse(request.body)));
  app.post('/api/v1/lectures/:id/reading', async (request) => {
    const id = idOf(request);
    await store.readAgain(id);
    reader.start(id);
    return store.lecture(id);
  });
  app.delete('/api/v1/lectures/:id', async (request, reply) => {
    const { id } = await store.lecture(idOf(request));
    await beforeRemove(id); // a job must not write into a lecture that is gone
    await store.remove(id);
    await storage.remove(id);
    return reply.code(204).send();
  });
  app.get('/api/v1/lectures/:id/units/:number/picture', async (request, reply) => {
    const { id, number } = Picture.parse(request.params);
    await store.lecture(id);
    const key = pictureKey(id, number, PictureSize.parse(request.query).size);
    if (!(await storage.has(key))) throw notFound();
    return reply.type('image/webp').header('cache-control', 'private, max-age=86400').header('x-content-type-options', 'nosniff').send(storage.read(key));
  });

  app.post('/api/v1/lectures', async (request, reply): Promise<UploadResult> => {
    const id = randomUUID();
    let kept = false;
    try {
      const { files, subject } = await receive(request, id);
      const existing = await store.withSameFiles(files);
      if (existing) return { lecture: await store.lecture(existing), existing: true };
      const [first] = files;
      if (!first) throw new Refused(400, 'no_file', 'اختار ملف الأول.');
      await store.create(id, (PHOTO_TYPES.includes(typeOf(first.name)) && files.length > 1 ? '' : titleOf(first.name)) || 'محاضرة من غير اسم', subject, files);
      kept = true;
      reader.start(id);
      reply.code(201);
      return { lecture: await store.lecture(id), existing: false };
    } finally {
      if (!kept) await storage.remove(id);
    }
  });

  /** Saves the files straight to disk as they arrive, so a large lecture never fills the memory. */
  async function receive(request: FastifyRequest, id: string) {
    if (!request.isMultipart()) throw new Refused(400, 'no_file', 'اختار ملف الأول.');
    const files: StoredFile[] = [];
    let subject = '';
    for await (const part of request.parts()) {
      if (part.type === 'field') {
        if (part.fieldname === 'subject') subject = z.string().trim().max(80).parse(part.value);
        continue;
      }
      const name = path.basename(part.filename.replaceAll('\\', '/')).normalize('NFC').slice(-255);
      const type = typeOf(name);
      if (!UPLOAD_TYPES.includes(type)) throw new Refused(400, 'wrong_type', `«${name}» نوعه مش مدعوم. ارفع PDF أو PowerPoint أو Word أو صور.`);
      if (files.length && !(PHOTO_TYPES.includes(type) && PHOTO_TYPES.includes(typeOf(files[0]?.name ?? '')))) throw new Refused(400, 'mixed_files', 'ارفع ملف واحد في كل مرة، أو كذا صورة مع بعض.');
      const hash = createHash('sha256');
      let size = 0;
      const key = `${id}/original/${files.length}${type}`;
      await storage.save(key, part.file.pipe(new Transform({ transform(chunk: Buffer, _encoding, done) { hash.update(chunk); size += chunk.length; done(null, chunk); } })));
      if (part.file.truncated) throw new Refused(413, 'too_large', `«${name}» أكبر من ${MAX_FILE_BYTES / 1024 / 1024} ميجا. احفظه PDF بحجم أصغر وجرّب تاني.`);
      files.push({ name, size, sha256: hash.digest('hex'), key });
    }
    return { files, subject };
  }
}
