import type { LectureDetails, Section, Study } from '@fahim/contracts';
import { Button, cx, IconButton } from '@fahim/ui';
import { Headphones, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { RunStatus, useStart } from './Analyse.tsx';
import { clock, lastRun, nextSection, placeOf, turnAt } from './logic.ts';

const NAME = { explainer: 'شريف', student: 'منى' };
const SPEEDS = [1, 1.25, 1.5, 0.75];

export function ListenTab({ lecture, study, onChange }: { lecture: LectureDetails; study: Study; onChange: () => void }) {
  const [params, setParams] = useSearchParams();
  const index = params.has('part') ? study.sections.findIndex((s) => s.number === Number(params.get('part'))) : nextSection(study.sections);
  const section = study.sections[index] ?? study.sections[0];
  const { start, error, busy } = useStart(onChange);
  if (!section) return null;
  const run = lastRun(study.runs, 'dialogue', section.id);
  const make = () => void start(`/sections/${section.id}/dialogue`);
  return (
    <div className="mx-auto max-w-3xl">
      <label className="mb-6 block font-semibold">الجزء
        <select value={section.number} onChange={(e) => setParams({ part: e.target.value }, { replace: true, preventScrollReset: true })} className="mt-1.5 block min-h-12 w-full rounded-control border border-line bg-page px-4 font-normal">
          {study.sections.map((s) => <option key={s.id} value={s.number}>{s.number}. {s.title}{s.turns.length ? ' (جاهز)' : ''}</option>)}
        </select>
      </label>
      {run?.status !== 'done' && <div className="mb-6"><RunStatus run={run} lectureId={lecture.id} onAgain={make} onChange={onChange} /></div>}
      {error && <p role="alert" className="mb-4 font-semibold text-bad">{error}</p>}
      {section.turns.length ? (
        section.clips.length ? <Player key={section.id} section={section} making={run?.status === 'running'} /> : run?.status === 'running' ? <Words section={section} current={-1} onChoose={() => {}} /> : <DevicePlayer key={section.id} section={section} onRecord={make} />
      ) : run?.status !== 'running' && run?.status !== 'failed' && run?.status !== 'stopped' ? (
        <div className="rounded-panel bg-panel px-5 py-12 text-center">
          <h2 className="text-2xl">اسمع الجزء ده كإنه بودكاست</h2>
          <p className="mx-auto mt-2 max-w-[46ch] text-muted">شريف بيشرح، ومنى بتسأل اللي إنت كنت هتسأله. بيتعمل مرة واحدة ويتحفظ.</p>
          <Button className="mt-6" disabled={busy || !section.explained} onClick={make}><Headphones aria-hidden />اعمل الحوار</Button>
          {!section.explained && <p className="mt-3 text-sm text-muted">استنى لما الجزء ده يتشرح.</p>}
        </div>
      ) : null}
    </div>
  );
}

function Words({ section, current, onChoose }: { section: Section; current: number; onChoose: (turn: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { list.current?.children[current]?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [current]);
  return (
    <ol ref={list} className="flex flex-col gap-3 pb-6">
      {section.turns.map((t, i) => (
        <li key={i} className={cx('flex', t.speaker === 'student' && 'justify-end')}>
          <button onClick={() => onChoose(i)} aria-current={i === current ? 'true' : undefined} className={cx('max-w-[88%] rounded-panel px-5 py-3.5 text-start', t.speaker === 'explainer' ? 'bg-panel' : 'bg-marker', i === current && 'outline-2 outline-ink')}>
            <span className="block text-sm font-semibold text-muted">{NAME[t.speaker]}</span>
            {t.text}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** The bar at the bottom. It runs left to right, as media players do in Arabic apps. */
function Bar({ playing, onToggle, onBack, onNext, speed, onSpeed, children }: { playing: boolean; onToggle: () => void; onBack: () => void; onNext: () => void; speed: number; onSpeed: () => void; children: React.ReactNode }) {
  return (
    <div dir="ltr" className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] rounded-panel bg-brand p-4 text-white md:bottom-5">
      <div className="flex items-center justify-between gap-2">
        <span className="w-24 text-sm whitespace-nowrap tabular-nums">{children}</span>
        <div className="flex items-center gap-1 [&_button]:text-white [&_button:hover]:bg-white/15">
          <IconButton label="الجملة اللي فاتت" onClick={onBack}><SkipBack /></IconButton>
          <IconButton label={playing ? 'وقّف' : 'شغّل'} onClick={onToggle} className="size-14 rounded-full bg-marker-strong text-marker-ink! hover:bg-marker-strong!">{playing ? <Pause /> : <Play />}</IconButton>
          <IconButton label="الجملة اللي بعدها" onClick={onNext}><SkipForward /></IconButton>
        </div>
        <Button look="onBrand" aria-label={`السرعة ${speed}`} onClick={onSpeed} className="w-20 px-2 tabular-nums">{speed}×</Button>
      </div>
    </div>
  );
}

/** Plays the recorded clips one after another, and goes on by itself when the next one arrives. */
function Player({ section, making }: { section: Section; making: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const startAt = useRef(0);
  const [clip, setClip] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [wanted, setWanted] = useState(false); // the listener pressed play, even if the next clip is not here yet
  const [speed, setSpeed] = useState(0);
  const rate = SPEEDS[speed] ?? 1;
  const { clips, turns } = section;
  const now = clips[clip];
  const current = now ? turnAt(turns, now, seconds) : turns.length - 1;
  const before = clips.slice(0, clip).reduce((n, c) => n + c.seconds, 0);
  const total = clips.reduce((n, c) => n + c.seconds, 0);

  useEffect(() => {
    if (!audio.current) return;
    audio.current.playbackRate = rate;
    if (wanted && now) void audio.current.play().catch(() => setWanted(false));
    else audio.current.pause();
  }, [wanted, now, rate]);
  const jump = (turn: number) => {
    const place = placeOf(turns, clips, Math.min(turns.length - 1, Math.max(0, turn)));
    if (!place || !audio.current) return;
    if (place.clip === clip) audio.current.currentTime = place.seconds;
    else startAt.current = place.seconds;
    setClip(place.clip);
    setSeconds(place.seconds);
  };
  const ended = () => {
    if (clip < clips.length - 1 || making) {
      startAt.current = 0;
      setSeconds(0);
      setClip(clip + 1);
    } else setWanted(false);
  };
  const toggle = () => {
    if (!wanted && (clip >= clips.length || (clip === clips.length - 1 && audio.current?.ended))) jump(0);
    setWanted(!wanted);
  };
  return (
    <>
      <Words section={section} current={current} onChoose={(t) => { jump(t); setWanted(true); }} />
      <audio ref={audio} src={now ? `/api/v1/sections/${section.id}/clips/${clip}` : undefined} preload="auto" onLoadedMetadata={(e) => { e.currentTarget.currentTime = startAt.current; e.currentTarget.playbackRate = rate; }} onTimeUpdate={(e) => setSeconds(e.currentTarget.currentTime)} onEnded={ended} />
      <Bar playing={wanted} onToggle={toggle} onBack={() => jump(current - 1)} onNext={() => jump(current + 1)} speed={rate} onSpeed={() => setSpeed((speed + 1) % SPEEDS.length)}>
        {now ? `${clock(before + seconds)} / ${clock(total)}${making ? '+' : ''}` : 'بيسجّل…'}
      </Bar>
    </>
  );
}

/** Without a voice key, the computer's own Arabic voice reads the dialogue. It works offline, and it sounds like a machine. */
function DevicePlayer({ section, onRecord }: { section: Section; onRecord: () => void }) {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null | undefined>();
  const [turn, setTurn] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0);
  const rate = SPEEDS[speed] ?? 1;
  useEffect(() => {
    const find = () => {
      const arabic = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('ar'));
      setVoice(arabic.find((v) => /eg/i.test(v.lang.slice(2))) ?? arabic[0] ?? null);
    };
    find();
    speechSynthesis.addEventListener('voiceschanged', find);
    return () => { speechSynthesis.removeEventListener('voiceschanged', find); speechSynthesis.cancel(); };
  }, []);
  useEffect(() => {
    const said = section.turns[turn];
    if (!playing || !voice || !said) return;
    const words = new SpeechSynthesisUtterance(said.text);
    words.voice = voice;
    words.lang = voice.lang;
    words.rate = rate;
    words.pitch = said.speaker === 'student' ? 1.35 : 0.9;
    words.onend = () => (turn < section.turns.length - 1 ? setTurn(turn + 1) : setPlaying(false));
    speechSynthesis.speak(words);
    return () => { words.onend = null; speechSynthesis.cancel(); };
  }, [playing, turn, voice, rate, section.turns]);
  const go = (to: number) => setTurn(Math.min(section.turns.length - 1, Math.max(0, to)));
  return (
    <>
      <div className="mb-6 rounded-panel bg-panel px-5 py-4">
        <p>{voice === null ? 'جهازك مفيهوش صوت عربي، فالحوار مكتوب بس.' : 'ده صوت الجهاز، وهو آلي.'} الصوت المصري الطبيعي على جهازك لسه جاي. لو ضفت مفتاح Gemini من <Link to="/settings" className="text-link underline">الإعدادات</Link>، تقدر <button onClick={onRecord} className="text-link underline">تسجّل الحوار بيه</button>.</p>
      </div>
      <Words section={section} current={playing ? turn : -1} onChoose={(t) => { go(t); setPlaying(Boolean(voice)); }} />
      {voice && <Bar playing={playing} onToggle={() => setPlaying(!playing)} onBack={() => go(turn - 1)} onNext={() => go(turn + 1)} speed={rate} onSpeed={() => setSpeed((speed + 1) % SPEEDS.length)}>{turn + 1} / {section.turns.length}</Bar>}
    </>
  );
}
