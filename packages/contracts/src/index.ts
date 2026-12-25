/** Shapes shared by the API and the web app. Both sides check data against these, so they cannot drift apart. */
import { z } from 'zod';

export const HealthResponse = z.object({
  app: z.literal('fahim'),
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['up', 'down']),
  aiProvider: z.literal('mock'),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

/** Every failed request answers with this shape. `requestId` finds the matching line in the server log. */
export const ErrorResponse = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;

export const Subject = z.object({ id: z.uuid(), name: z.string(), examOn: z.iso.date().nullable() });
export type Subject = z.infer<typeof Subject>;
export const SubjectChange = z.object({ name: z.string().trim().min(1).max(80), examOn: z.iso.date().nullable() }).partial();
export type SubjectChange = z.infer<typeof SubjectChange>;

export const Lecture = z.object({
  id: z.uuid(),
  title: z.string(),
  subjectId: z.uuid().nullable(),
  status: z.enum(['reading', 'ready', 'failed']),
  /** Why reading failed. An unknown reason must still show, so this stays an open text. */
  problem: z.string().nullable(),
  unitCount: z.number(),
  unitsDone: z.number(),
  /** Where the student stopped, shared by the web and desktop apps. */
  lastUnit: z.number(),
  /** The first page that has a picture. */
  coverUnit: z.number().nullable(),
});
export type Lecture = z.infer<typeof Lecture>;

export const LectureUnit = z.object({
  number: z.number(),
  kind: z.enum(['page', 'slide', 'photo', 'part']),
  quality: z.enum(['text', 'picture', 'garbled']),
  picture: z.object({ width: z.number(), height: z.number() }).nullable(),
  lines: z.array(z.object({ text: z.string(), origin: z.enum(['page', 'notes']) })),
});
export type LectureUnit = z.infer<typeof LectureUnit>;
export const LectureDetails = Lecture.extend({ units: z.array(LectureUnit) });
export type LectureDetails = z.infer<typeof LectureDetails>;

export const LectureChange = z
  .object({ title: z.string().trim().min(1).max(200), /** The subject's name, created when it is new. Empty means none. */ subject: z.string().trim().max(80), lastUnit: z.number().int().min(1) })
  .partial();
export type LectureChange = z.infer<typeof LectureChange>;
/** `existing` means the same file was uploaded before, so that lecture is opened instead of a second copy. */
export const UploadResult = z.object({ lecture: Lecture, existing: z.boolean() });
export type UploadResult = z.infer<typeof UploadResult>;

export const PHOTO_TYPES = ['.jpg', '.jpeg', '.png', '.webp'];
export const UPLOAD_TYPES = ['.pdf', '.pptx', '.docx', ...PHOTO_TYPES];
export const MAX_FILE_BYTES = 200 * 1024 * 1024;
export const MAX_PHOTOS = 100;
