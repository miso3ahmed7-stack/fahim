import { ErrorResponse, Lecture, UploadResult } from '@fahim/contracts';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';

const BASE = '/api/v1';
/** A failed request, with a message ready to show. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const OFFLINE = 'السيرفر مش بيرد. اقفل فاهم وافتحه تاني.';
const errorFrom = (status: number, body: unknown) => new ApiError(status, ErrorResponse.safeParse(body).data?.error.message ?? OFFLINE);

export async function send<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const response = await fetch(BASE + path, { method, ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => {
    throw new ApiError(0, OFFLINE);
  });
  const answer: unknown = response.status === 204 ? undefined : await response.json().catch(() => null);
  if (!response.ok) throw errorFrom(response.status, answer);
  return schema.parse(answer);
}

/** XMLHttpRequest is used here because fetch cannot report how much was sent. */
export function uploadLecture(files: File[], subject: string, onProgress: (part: number) => void, signal: AbortSignal): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.set('subject', subject);
    for (const file of files) form.append('files', file);
    const request = new XMLHttpRequest();
    request.open('POST', `${BASE}/lectures`);
    request.responseType = 'json';
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    request.onload = () => (request.status < 300 ? resolve(UploadResult.parse(request.response)) : reject(errorFrom(request.status, request.response)));
    request.onerror = () => reject(new ApiError(0, OFFLINE));
    request.onabort = () => reject(new DOMException('cancelled', 'AbortError'));
    signal.addEventListener('abort', () => request.abort());
    request.send(form);
  });
}

export const pictureUrl = (lectureId: string, unit: number, size: 'large' | 'small' = 'large') => `${BASE}/lectures/${lectureId}/units/${unit}/picture?size=${size}`;

export type Loaded<T> = { state: 'loading' } | { state: 'error'; error: ApiError } | { state: 'ready'; data: T };
/** Loads one address, and again every second while `again` says it is still changing. */
export function useApi<T>(path: string, schema: z.ZodType<T>, again: (data: T) => boolean = () => false) {
  const [result, setResult] = useState<{ path: string; loaded: Loaded<T> } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    let timer = 0;
    const load = async () => {
      let loaded: Loaded<T>;
      try {
        loaded = { state: 'ready', data: await send('GET', path, schema) };
      } catch (error) {
        loaded = { state: 'error', error: error instanceof ApiError ? error : new ApiError(500, 'حصلت مشكلة عندنا. جرّب تاني.') };
      }
      if (!live) return;
      setResult({ path, loaded });
      if (loaded.state === 'ready' && again(loaded.data)) timer = window.setTimeout(load, 1000);
    };
    void load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `schema` and `again` are constants of the calling screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, round]);
  const reload = useCallback(() => setRound((r) => r + 1), []);
  const loaded: Loaded<T> = result?.path === path ? result.loaded : { state: 'loading' };
  return { loaded, reload };
}
export const Lectures = z.array(Lecture);
