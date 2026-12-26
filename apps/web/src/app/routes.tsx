import { Button, Notice } from '@fahim/ui';
import { createBrowserRouter, createMemoryRouter, Link } from 'react-router';
import { DesignPage } from '../features/design/DesignPage.tsx';
import { ExamPage } from '../features/exam/ExamPage.tsx';
import { HomePage } from '../features/home/HomePage.tsx';
import { SettingsPage } from '../features/settings/SettingsPage.tsx';
import { StatusPage } from '../features/status/StatusPage.tsx';
import { LecturePage } from '../features/study/LecturePage.tsx';
import { UploadPage } from '../features/upload/UploadPage.tsx';
import { Shell } from './Shell.tsx';

const Missing = () => (
  <Notice title="الصفحة دي مش موجودة" action={<Button asChild><Link to="/">الرئيسية</Link></Button>}>
    ممكن الرابط اتغير أو اتكتب غلط.
  </Notice>
);
const Crashed = () => (
  <Notice tone="error" title="الصفحة دي وقفت" action={<Button onClick={() => location.reload()}>حمّلها تاني</Button>}>
    اللي حفظته موجود. لو المشكلة اتكررت، ابعت اسم الصفحة وآخر حاجة دوست عليها.
  </Notice>
);

// The design preview (vite build --mode preview) runs inside another page, where the address bar is not ours.
const createRouter = import.meta.env.MODE === 'preview' ? createMemoryRouter : createBrowserRouter;

export const router = createRouter([
  {
    element: <Shell />,
    errorElement: <Crashed />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'lectures/:id/:tab?', element: <LecturePage /> },
      { path: 'exams/:id', element: <ExamPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'upload', element: <UploadPage /> },
      { path: 'design', element: <DesignPage /> },
      { path: 'status', element: <StatusPage /> },
      { path: '*', element: <Missing /> },
    ],
  },
]);
