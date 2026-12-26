import { LectureDetails, Study } from '@fahim/contracts';
import { Button, IconButton, LoadingLines, Notice, ProgressBar, Tabs } from '@fahim/ui';
import { Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { send, useApi } from '../../api/client.ts';
import { PAGE } from '../../app/Shell.tsx';
import { useTitle } from '../../app/useTitle.ts';
import { EditLecture } from '../reader/EditLecture.tsx';
import { PagesTab } from '../reader/PagesTab.tsx';
import { countOf, problemOf } from '../reader/words.ts';
import { Analyse, RunStatus, useStart } from './Analyse.tsx';
import { ExamsTab } from './ExamsTab.tsx';
import { ExplainTab } from './ExplainTab.tsx';
import { ListenTab } from './ListenTab.tsx';
import { lastRun } from './logic.ts';
import { KnowledgeTab, SummaryTab } from './SummaryTab.tsx';

const TABS = [['explain', 'الشرح'], ['listen', 'الحوار'], ['exams', 'الامتحان'], ['summary', 'الخلاصة'], ['map', 'خريطة المعرفة'], ['pages', 'المحاضرة الأصلية']] as const;

/** One lecture: its pages as soon as they are read, and everything built from understanding it. */
export function LecturePage() {
  const { id = '', tab = 'explain' } = useParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const { loaded, reload } = useApi(`/lectures/${id}`, LectureDetails, (l) => l.status === 'reading');
  const { loaded: studied, reload: reloadStudy } = useApi(`/lectures/${id}/study`, Study, (s) => s.runs.some((r) => r.status === 'running'));
  const existing = (useLocation().state as { existing?: boolean } | null)?.existing;
  const { start } = useStart(reloadStudy);
  useTitle(loaded.state === 'ready' ? loaded.data.title : 'محاضرة');
  // The analysis adds the words inside pictures as new lines, so the pages are loaded again once it has planned the parts.
  const parts = studied.state === 'ready' ? studied.data.sections.length : 0;
  useEffect(() => { if (parts) reload(); }, [parts, reload]);

  if (loaded.state === 'loading' || (studied.state === 'loading' && loaded.state !== 'error')) return <div className={`${PAGE} py-10`}><LoadingLines lines={8} /></div>;
  if (loaded.state === 'error' || studied.state === 'error') {
    const missing = loaded.state === 'error' && (loaded.error.status === 404 || loaded.error.status === 400);
    return <Notice tone={missing ? 'plain' : 'error'} title={missing ? 'المحاضرة دي مش موجودة' : 'المحاضرة مفتحتش'} action={<>{!missing && <Button onClick={() => { reload(); reloadStudy(); }}>جرّب تاني</Button>}<Button asChild look="quiet"><Link to="/">الرئيسية</Link></Button></>}>{missing ? 'ممكن تكون اتمسحت.' : 'السيرفر مش بيرد. لو اتكررت، اقفل فاهم وافتحه تاني.'}</Notice>;
  }
  const lecture = loaded.data;
  const study = studied.state === 'ready' ? studied.data : null;
  if (!study) return null;
  if (lecture.status === 'failed') {
    const { why, fix } = problemOf(lecture);
    const again = () => send('POST', `/lectures/${id}/reading`, z.unknown()).finally(reload);
    return <><Notice tone="error" title={why} action={<><Button onClick={() => void again()}>جرّب تاني</Button><Button asChild look="quiet"><Link to="/upload">ارفع ملف تاني</Link></Button></>}>{fix}</Notice><EditLecture lecture={lecture} onSaved={reload} onlyDelete /></>;
  }

  const reading = lecture.status === 'reading';
  const run = lastRun(study.runs, 'analysis');
  // The first explained part is enough to start studying. The rest arrives while the student reads.
  const begun = study.sections.some((s) => s.explained);
  const progress = reading && (
    <div className="mb-6">
      <p className="mb-2 text-muted">{lecture.unitCount ? `بيجهّز الصور: ${lecture.unitsDone} من ${countOf(lecture.unitCount)}` : 'بيفتح الملف…'}</p>
      <ProgressBar value={lecture.unitCount ? lecture.unitsDone / lecture.unitCount : 0} label="تقدم القراية" />
    </div>
  );
  const content = (name: string) => {
    if (name === 'pages') return lecture.units.length ? <PagesTab key={lecture.id} lecture={lecture} /> : <LoadingLines />;
    if (reading) return <p className="text-muted">التحليل بيفتح أول ما الصور تخلص. لحد وقتها تقدر تقرا من «المحاضرة الأصلية».</p>;
    if (!begun) return <Analyse lecture={lecture} run={run} onChange={reloadStudy} />;
    const props = { lecture, study, onChange: reloadStudy };
    const views = { explain: <ExplainTab {...props} />, listen: <ListenTab {...props} />, exams: <ExamsTab {...props} />, summary: <SummaryTab study={study} />, map: <KnowledgeTab study={study} lectureId={lecture.id} /> };
    return (
      <>
        {run && run.status !== 'done' && <div className="mb-8"><RunStatus run={run} lectureId={lecture.id} onAgain={() => void start(`/lectures/${lecture.id}/analysis`)} onChange={reloadStudy} /></div>}
        {views[name as keyof typeof views]}
      </>
    );
  };
  const value = TABS.some(([t]) => t === tab) ? tab : 'explain';
  return (
    <div className={`${PAGE} pt-7 pb-14`}>
      {existing && <p role="status" className="mb-5 rounded-control bg-panel px-4 py-3">الملف ده مرفوع قبل كده، فدي نفس المحاضرة.</p>}
      <header className="mb-4 flex items-start justify-between gap-4">
        <h1 className="text-2xl sm:text-4xl"><bdi>{lecture.title}</bdi></h1>
        <IconButton label="تعديل المحاضرة" onClick={() => setEditing(true)}><Pencil /></IconButton>
      </header>
      {progress}
      <Tabs label="أقسام المحاضرة" value={value} onChange={(next) => void navigate(`/lectures/${lecture.id}/${next}`, { replace: true, preventScrollReset: true })} items={TABS.map(([t, label]) => ({ id: t, label, content: t === value ? content(t) : null }))} />
      <EditLecture lecture={lecture} open={editing} onClose={() => setEditing(false)} onSaved={reload} />
    </div>
  );
}
