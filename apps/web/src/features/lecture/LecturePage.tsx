import { Button, Notice, Tabs } from '@fahim/ui';
import { ClipboardCheck } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { PAGE } from '../../app/Shell.tsx';
import { Rich } from '../../app/Text.tsx';
import { useTitle } from '../../app/useTitle.ts';
import { sampleLecture } from '../../samples/lecture.ts';
import { ExplainTab } from './ExplainTab.tsx';
import { KnowledgeTab } from './KnowledgeTab.tsx';
import { ListenTab } from './ListenTab.tsx';

export function LecturePage() {
  const { id, tab = 'explain' } = useParams();
  const navigate = useNavigate();
  const lecture = id === sampleLecture.id ? sampleLecture : null;
  useTitle(lecture?.title ?? 'محاضرة');
  if (!lecture) return <Notice title="المحاضرة دي مش موجودة" action={<Button asChild><Link to="/">الرئيسية</Link></Button>}>ممكن تكون اتمسحت.</Notice>;

  const tabs = [
    { id: 'explain', label: 'الشرح', content: <ExplainTab lecture={lecture} /> },
    { id: 'listen', label: 'الحوار', content: <ListenTab lecture={lecture} /> },
    { id: 'summary', label: 'الخلاصة', content: <ul className="flex max-w-[68ch] list-disc flex-col gap-3 ps-6 text-lg">{lecture.summary.map((s) => <li key={s}><Rich>{s}</Rich></li>)}</ul> },
    { id: 'knowledge', label: 'خريطة المعرفة', content: <KnowledgeTab lecture={lecture} /> },
  ];
  return (
    <div className={`${PAGE} pt-7 pb-14`}>
      <header className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted"><bdi>{lecture.subject}</bdi></p>
          <h1 className="text-2xl sm:text-4xl"><bdi>{lecture.title}</bdi></h1>
        </div>
        <Button asChild look="quiet"><Link to="/exam"><ClipboardCheck aria-hidden />امتحان عليها</Link></Button>
      </header>
      <Tabs label="أقسام المحاضرة" items={tabs} value={tabs.some((t) => t.id === tab) ? tab : 'explain'} onChange={(next) => void navigate(`/lectures/${lecture.id}/${next}`, { replace: true, preventScrollReset: true })} />
    </div>
  );
}
