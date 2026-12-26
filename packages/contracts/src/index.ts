/** Shapes shared by the API and the web app. Both sides check data against these, so they cannot drift apart. */
import { z } from 'zod';

export const HealthResponse = z.object({
  app: z.literal('fahim'),
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['up', 'down']),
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
  /** How many parts it was explained in, and how many the student finished. */
  sections: z.number(),
  understood: z.number(),
});
export type Lecture = z.infer<typeof Lecture>;

export const LectureUnit = z.object({
  number: z.number(),
  kind: z.enum(['page', 'slide', 'photo', 'part']),
  quality: z.enum(['text', 'picture', 'garbled']),
  picture: z.object({ width: z.number(), height: z.number() }).nullable(),
  lines: z.array(z.object({ text: z.string(), origin: z.enum(['page', 'notes', 'figure']) })),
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

/** A piece of work done by an AI in the background. `step` is ready to show. */
export const Run = z.object({
  id: z.uuid(),
  job: z.enum(['analysis', 'dialogue', 'exam']),
  sectionId: z.uuid().nullable(),
  status: z.enum(['running', 'done', 'failed', 'stopped']),
  step: z.string(),
  done: z.number(),
  total: z.number(),
  problem: z.string().nullable(),
  cost: z.number().nullable(),
});
export type Run = z.infer<typeof Run>;

/** Lines are named by slide and place, such as 4.2. */
export const Point = z.object({
  id: z.uuid(),
  title: z.string(),
  kind: z.enum(['memorise', 'understand']),
  body: z.array(z.string()),
  again: z.array(z.array(z.string())),
  extra: z.object({ origin: z.enum(['inferred', 'outside']), text: z.string() }).nullable(),
  lines: z.array(z.string()),
});
export type Point = z.infer<typeof Point>;
export const Turn = z.object({ speaker: z.enum(['explainer', 'student']), text: z.string() });
export type Turn = z.infer<typeof Turn>;
export const Clip = z.object({ from: z.number(), to: z.number(), seconds: z.number() });
export type Clip = z.infer<typeof Clip>;
export const Section = z.object({
  id: z.uuid(),
  number: z.number(),
  title: z.string(),
  goal: z.string(),
  slides: z.array(z.number()),
  explained: z.boolean(),
  understood: z.boolean(),
  points: z.array(Point),
  /** Lines no point explains. The product's main promise is that this is empty, so it is shown when it is not. */
  missed: z.array(z.string()),
  turns: z.array(Turn),
  clips: z.array(Clip),
});
export type Section = z.infer<typeof Section>;
export const Study = z.object({
  sections: z.array(Section),
  concepts: z.array(z.object({ name: z.string(), arabic: z.string(), meaning: z.string(), learn: z.enum(['memorise', 'understand']), lines: z.array(z.string()) })),
  relations: z.array(z.object({ from: z.string(), verb: z.string(), to: z.string(), why: z.string(), origin: z.enum(['lecture', 'inferred']), line: z.string().nullable() })),
  comparisons: z.array(z.object({ title: z.string(), items: z.array(z.string()), rows: z.array(z.object({ point: z.string(), values: z.array(z.string()) })), key: z.string() })),
  summary: z.array(z.string()),
  exams: z.array(z.object({ id: z.uuid(), title: z.string(), questions: z.number(), best: z.number().nullable() })),
  runs: z.array(Run),
});
export type Study = z.infer<typeof Study>;

export const ExamOrder = z.object({ sectionId: z.uuid().nullable(), mcq: z.number().int().min(0).max(40), essay: z.number().int().min(0).max(10), level: z.enum(['easy', 'mixed', 'hard']) }).refine((o) => o.mcq + o.essay > 0);
export type ExamOrder = z.infer<typeof ExamOrder>;
/** The answers stay on the server until the exam is handed in. */
export const Exam = z.object({ id: z.uuid(), lectureId: z.uuid(), title: z.string(), questions: z.array(z.object({ kind: z.enum(['mcq', 'essay']), skill: z.string(), text: z.string(), options: z.array(z.string()) })) });
export type Exam = z.infer<typeof Exam>;
export const ExamAnswers = z.object({ answers: z.array(z.object({ choice: z.number().int().min(0).max(3).nullable(), written: z.string().max(5000) })).max(60) });
export type ExamAnswers = z.infer<typeof ExamAnswers>;
export const ExamResult = z.object({
  score: z.number(),
  total: z.number(),
  questions: z.array(z.object({ text: z.string(), topic: z.string(), options: z.array(z.object({ text: z.string(), why: z.string() })), correct: z.number().nullable(), answer: z.string(), why: z.string(), line: z.string(), choice: z.number().nullable(), written: z.string(), score: z.number(), feedback: z.string() })),
});
export type ExamResult = z.infer<typeof ExamResult>;

/** Whether a key is saved, and its last letters. The key itself never leaves the server. */
export const LocalAi = z.object({
  state: z.enum(['missing', 'downloading', 'ready']),
  model: z.string(),
  done: z.number(),
  total: z.number(),
  problem: z.enum(['offline', 'space', 'damaged', 'driver', 'internal']).nullable(),
  computer: z.object({ gpu: z.object({ name: z.string(), vramGb: z.number(), driverOk: z.boolean() }).nullable(), ramGb: z.number(), freeBytes: z.number() }),
  speed: z.number(),
});
export type LocalAi = z.infer<typeof LocalAi>;
/** The AI on this computer is the default. The others are only used when the student chooses them. */
export const Settings = z.object({ provider: z.enum(['local', 'claude', 'gemini']), claudeModel: z.enum(['claude-opus-5-6', 'claude-sonnet-5-6']), claudeKey: z.string().nullable(), geminiKey: z.string().nullable(), ready: z.boolean() });
export type Settings = z.infer<typeof Settings>;
/** An empty key removes the saved one. */
export const SettingsChange = z.object({ provider: Settings.shape.provider, claudeModel: Settings.shape.claudeModel, claudeKey: z.string().trim().max(300), geminiKey: z.string().trim().max(300) }).partial();
export type SettingsChange = z.infer<typeof SettingsChange>;
/** Dollars, or null when the chosen provider has a free plan. Minutes are only known for the AI on this computer. */
export const Estimate = z.object({ cost: z.number().nullable(), minutes: z.number().nullable() });
export type Estimate = z.infer<typeof Estimate>;
