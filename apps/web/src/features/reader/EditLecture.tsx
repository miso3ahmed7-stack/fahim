import { Subject, type Lecture } from '@fahim/contracts';
import { Button, Dialog, Field } from '@fahim/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { ApiError, send, useApi } from '../../api/client.ts';

const Subjects = z.array(Subject);
const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : 'حصلت مشكلة عندنا. جرّب تاني.');

/** Renames a lecture, moves it to a subject, or deletes it. `onlyDelete` is for a lecture that could not be read. */
export function EditLecture({ lecture, open = false, onClose = () => {}, onSaved, onlyDelete }: { lecture: Lecture; open?: boolean; onClose?: () => void; onSaved: () => void; onlyDelete?: boolean }) {
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    try {
      await send('DELETE', `/lectures/${lecture.id}`, z.unknown());
      void navigate('/', { replace: true });
    } catch (failure) {
      setError(messageOf(failure));
    }
  };
  return (
    <>
      {onlyDelete && <p className="text-center"><button onClick={() => setDeleting(true)} className="min-h-11 px-4 text-bad underline">امسح المحاضرة</button></p>}
      <Dialog open={open && !deleting} onClose={onClose} title="تعديل المحاضرة">
        <Form lecture={lecture} onDone={() => { onClose(); onSaved(); }} onDelete={() => setDeleting(true)} />
      </Dialog>
      <Dialog open={deleting} onClose={() => setDeleting(false)} title="تمسح المحاضرة؟" actions={<><Button onClick={() => void remove()} className="bg-[#b01c34] hover:bg-[#8f1529]">امسحها</Button><Button look="quiet" onClick={() => setDeleting(false)}>سيبها</Button></>}>
        <p>«<bdi>{lecture.title}</bdi>» والملف اللي رفعته هيتمسحوا من فاهم، ومش هينفع ترجّعهم. الملف الأصلي على جهازك مش هيتأثر.</p>
        {error && <p role="alert" className="mt-3 font-semibold text-bad">{error}</p>}
      </Dialog>
    </>
  );
}

function Form({ lecture, onDone, onDelete }: { lecture: Lecture; onDone: () => void; onDelete: () => void }) {
  const { loaded } = useApi('/subjects', Subjects);
  const [title, setTitle] = useState(lecture.title);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState('');
  const subjects = loaded.state === 'ready' ? loaded.data : [];
  const subject = typed ?? subjects.find((s) => s.id === lecture.subjectId)?.name ?? '';
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await send('PATCH', `/lectures/${lecture.id}`, z.unknown(), { title, ...(typed === null ? {} : { subject }) });
      onDone();
    } catch (failure) {
      setError(messageOf(failure));
    }
  };
  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-5">
      <Field label="الاسم"><input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} dir="auto" /></Field>
      <Field label="المادة"><input value={subject} onChange={(e) => setTyped(e.target.value)} list="edit-subjects" maxLength={80} dir="auto" autoComplete="off" /></Field>
      <datalist id="edit-subjects">{subjects.map((s) => <option key={s.id} value={s.name} />)}</datalist>
      {error && <p role="alert" className="font-semibold text-bad">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!title.trim()}>احفظ</Button>
        <Button look="quiet" onClick={onDelete} className="ms-auto text-bad">امسح المحاضرة</Button>
      </div>
    </form>
  );
}
