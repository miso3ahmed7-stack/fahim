import { Button, cx, IconButton } from '@fahim/ui';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { turnAt } from '../../samples/logic.ts';
import type { Lecture } from '../../samples/types.ts';

const NAME = { explainer: 'الشارح', student: 'الطالب' };
const SPEEDS = [1, 1.25, 1.5, 0.75];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Prototype of the dialogue player. Time moves and the words follow it; the voices arrive in phase 9.
    The controls run left to right, as media players do in Arabic apps. */
export function ListenTab({ lecture }: { lecture: Lecture }) {
  const turns = lecture.dialogue;
  const starts = turns.map((_, i) => turns.slice(0, i).reduce((t, x) => t + x.seconds, 0));
  const total = turns.reduce((t, x) => t + x.seconds, 0);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0);
  const rate = SPEEDS[speed] ?? 1;
  const list = useRef<HTMLOListElement>(null);
  const current = turnAt(turns, elapsed);
  const done = elapsed >= total;
  const running = playing && !done;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setElapsed((t) => Math.min(total, t + 0.25 * rate)), 250);
    return () => clearInterval(timer);
  }, [running, rate, total]);
  useEffect(() => {
    if (running) list.current?.children[current]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [current, running]);

  const jump = (turn: number) => setElapsed(starts[Math.min(turns.length - 1, Math.max(0, turn))] ?? 0);
  const toggle = () => {
    if (done) setElapsed(0);
    setPlaying(!running);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-6 text-muted">الصوت لسه مش موجود. ده شكل المشغّل والنص بيمشي معاه، والأصوات هتتضاف بعد اختبار السمع.</p>
      <ol ref={list} className="flex flex-col gap-3 pb-6">
        {turns.map((t, i) => (
          <li key={t.text} className={cx('flex', t.speaker === 'student' && 'justify-end')}>
            <button onClick={() => jump(i)} aria-current={i === current ? 'true' : undefined} className={cx('max-w-[88%] rounded-panel px-5 py-3.5 text-start transition-opacity', t.speaker === 'explainer' ? 'bg-panel' : 'bg-marker', i === current ? 'outline-2 outline-ink' : running && 'opacity-60')}>
              <span className="block text-sm font-semibold text-muted">{NAME[t.speaker]}</span>
              {t.text}
            </button>
          </li>
        ))}
      </ol>
      <div dir="ltr" className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] rounded-panel bg-brand p-4 text-white md:bottom-5">
        <input type="range" aria-label="مكانك في الحوار" aria-valuetext={`${clock(elapsed)} من ${clock(total)}`} min={0} max={total} step={0.25} value={elapsed} onChange={(e) => setElapsed(Number(e.target.value))} className="h-6 w-full accent-marker-strong" />
        <div className="flex items-center justify-between gap-2">
          <span className="w-20 text-sm whitespace-nowrap tabular-nums">{clock(elapsed)} / {clock(total)}</span>
          <div className="flex items-center gap-1 [&_button]:text-white [&_button:hover]:bg-white/15">
            <IconButton label="الجملة اللي فاتت" onClick={() => jump(current - 1)}><SkipBack /></IconButton>
            <IconButton label={running ? 'وقّف' : 'شغّل'} onClick={toggle} className="size-14 rounded-full bg-marker-strong text-marker-ink! hover:bg-marker-strong!">{running ? <Pause /> : <Play />}</IconButton>
            <IconButton label="الجملة اللي بعدها" onClick={() => jump(current + 1)}><SkipForward /></IconButton>
          </div>
          <Button look="onBrand" aria-label={`السرعة ${rate}`} onClick={() => setSpeed((speed + 1) % SPEEDS.length)} className="w-20 px-2 tabular-nums">{rate}×</Button>
        </div>
      </div>
    </div>
  );
}
