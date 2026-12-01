import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { LuX, LuTriangleAlert, LuFlag, LuClock, LuCalendar, LuCircleCheck } from 'react-icons/lu';
import type { Course, Data, Task } from './types';
import { ddayLabel, urgency, toMin, nextSubtask } from './logic';
import { elapsedMs } from './store';

/* ---------- 모달 ---------- */
export const Modal = ({ title, onClose, children, footer, narrow }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; narrow?: boolean }) => {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (narrow ? ' narrow' : '')} role="dialog" aria-modal="true">
        <div className="mh"><h2>{title}</h2><button className="btn icon ghost" aria-label="닫기" onClick={onClose}><LuX /></button></div>
        <div className="mb">{children}</div>
        {footer && <div className="mf">{footer}</div>}
      </div>
    </div>
  );
};

/* ---------- 확인창 · 토스트 (브라우저 confirm 대신) ---------- */
type Ask = { msg: string; ok: string; danger?: boolean; resolve: (v: boolean) => void } | null;
let askState: Ask = null; let toastMsg = ''; let toastT: any;
const hs = new Set<() => void>(); const emit = () => hs.forEach(f => f());
let snap = { askState, toastMsg };
export const ask = (msg: string, ok = '확인', danger = false) =>
  new Promise<boolean>(resolve => { askState = { msg, ok, danger, resolve }; snap = { askState, toastMsg }; emit(); });
export const toast = (m: string) => {
  toastMsg = m; snap = { askState, toastMsg }; emit(); clearTimeout(toastT);
  toastT = setTimeout(() => { toastMsg = ''; snap = { askState, toastMsg }; emit(); }, 2600);
};
export const DialogHost = () => {
  const s = useSyncExternalStore(cb => { hs.add(cb); return () => hs.delete(cb); }, () => snap);
  const close = (v: boolean) => { s.askState?.resolve(v); askState = null; snap = { askState, toastMsg }; emit(); };
  return <>
    {s.askState && <Modal narrow title="확인" onClose={() => close(false)} footer={<>
      <button className="btn" onClick={() => close(false)}>취소</button>
      <button className={'btn primary'} style={s.askState.danger ? { background: 'var(--bad)', color: '#fff' } : undefined} onClick={() => close(true)}>{s.askState.ok}</button></>}>
      <p style={{ margin: 0 }}>{s.askState.msg}</p></Modal>}
    {s.toastMsg && <div className="toast" role="status">{s.toastMsg}</div>}
  </>;
};

/* ---------- 진행률 ---------- */
export const Ring = ({ value, size = 64, stroke = 8, color = 'var(--primary)', label }: { value: number; size?: number; stroke?: number; color?: string; label?: React.ReactNode }) => {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`진행률 ${Math.round(value * 100)}%`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * Math.min(1, value)} ${c}`} />
      </svg>
      <b className="num" style={size < 56 ? { fontSize: 12 } : undefined}>{label ?? `${Math.round(value * 100)}%`}</b>
    </div>
  );
};
export const Bar = ({ value, color, thick }: { value: number; color?: string; thick?: boolean }) =>
  <div className={'bar' + (thick ? ' thick' : '')} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
    <i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} /></div>;

/* ---------- 마감 배지: 색 + 텍스트 + 아이콘 ---------- */
export const DDay = ({ task, now }: { task: Task; now: Date }) => {
  if (task.status === 'done') return <span className="dd done"><LuCircleCheck />완료</span>;
  const u = urgency(task, now);
  const Icon = u === 'over' ? LuTriangleAlert : u === 'hot' ? LuFlag : u === 'soon' ? LuClock : LuCalendar;
  return <span className={'dd ' + u}><Icon />{u === 'over' ? '마감 지남' : ddayLabel(task.due, now)}</span>;
};
export const CourseTag = ({ course }: { course?: Course }) => course
  ? <span className="chip ccol" style={{ background: course.color, borderColor: 'transparent' }}>{course.name}</span>
  : <span className="chip">과목 없음</span>;

/* ---------- 세부 작업 수량 ---------- */
export const Stepper = ({ value, max, onChange, disabled, label }: { value: number; max: number; onChange: (v: number) => void; disabled?: boolean; label: string }) => {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(value)), [value]);
  return (
    <div className="stepper">
      <button aria-label={`${label} 하나 빼기`} disabled={disabled || value <= 0} onClick={() => onChange(value - 1)}>−</button>
      <input aria-label={`${label} 완료 개수`} inputMode="numeric" className="num" value={`${txt}`} disabled={disabled}
        onChange={e => setTxt(e.target.value.replace(/[^\d]/g, ''))}
        onBlur={() => { const v = parseInt(txt || '0', 10); onChange(isNaN(v) ? value : v); }}
        onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      <span className="num muted small" style={{ paddingRight: 6 }}>/ {max}</span>
      <button aria-label={`${label} 하나 완료`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
};

/* ---------- 캐릭터 ---------- */
export type CharState = 'idle' | 'focus' | 'focus-cozy' | 'reading' | 'short-break' | 'long-break' | 'alarm' | 'cheer' | 'sleep';
const ANIM: Record<CharState, string | null> = {
  idle: 'cozy-idle', focus: 'study-writing', 'focus-cozy': 'cozy-laptop-mug', reading: 'cozy-reading', 'short-break': 'cozy-cookie',
  'long-break': null, alarm: 'cozy-alarm', cheer: 'cozy-cheer', sleep: 'cozy-sleep',
};
export const Character = ({ state, reduce, size = 132, className = '' }: { state: CharState; reduce: boolean; size?: number; className?: string }) => {
  const a = ANIM[state];
  const src = !a ? 'assets/characters/puffy-rest.png' : reduce ? `assets/characters/still-${a}.png` : `assets/animations/${a}.gif`;
  const alt = { idle: '쉬고 있는 Dozy', focus: '필기하며 공부하는 Study Dozy', 'focus-cozy': '노트북으로 작업하는 Dozy', reading: '책 읽는 Dozy', 'short-break': '쿠키 먹으며 쉬는 Dozy', 'long-break': '이불 덮고 쉬는 Puffy Dozy', alarm: '알람시계를 든 Dozy', cheer: '만세하는 Dozy', sleep: '자고 있는 Dozy' }[state];
  return <img className={'pixel char-img ' + className} style={{ width: size, height: size }} src={src} alt={alt} draggable={false} />;
};
export const charStateOf = (data: Data, now: Date, flash?: 'alarm' | 'cheer' | null): { state: CharState; say: string } => {
  const n = data.prefs.charName || 'Dozy';
  if (flash === 'cheer') return { state: 'cheer', say: `해냈어요! ${n}도 신났어요` };
  if (flash === 'alarm') return { state: 'alarm', say: '타이머가 끝났어요' };
  const t = data.timer;
  if (t) {
    if (t.kind === 'break') return (t.targetMin ?? 0) >= 15 ? { state: 'long-break', say: `${n}랑 푹 쉬는 중` } : { state: 'short-break', say: `${n}랑 간식 타임` };
    const task = data.tasks.find(x => x.id === t.taskId);
    const course = data.courses.find(c => c.id === task?.courseId);
    const sub = task?.subtasks.find(s => s.id === t.subtaskId);
    const style = course?.character && course.character !== 'auto' ? course.character : data.prefs.character;
    if (sub && /조사|읽|리서치|레퍼런스|자료/.test(sub.name)) return { state: 'reading', say: `${n}도 같이 자료 보는 중` };
    if (t.pausedAt) return { state: 'idle', say: '잠깐 멈춤' };
    return { state: style === 'cozy' ? 'focus-cozy' : 'focus', say: `${n}도 같이 집중하는 중` };
  }
  if (data.lastDone && now.getTime() - data.lastDone < 8000) return { state: 'cheer', say: `해냈어요! ${n}도 신났어요` };
  const m = now.getHours() * 60 + now.getMinutes();
  const bed = toMin(data.prefs.bed), wake = toMin(data.prefs.wake);
  const asleep = bed > wake ? (m >= bed || m < wake) : (m >= bed && m < wake);
  if (asleep) return { state: 'sleep', say: '잘 시간이에요. 내일 이어서 해요' };
  return { state: 'idle', say: data.tasks.some(x => x.status !== 'done') ? '오늘은 뭐부터 할까요?' : '느긋한 하루예요' };
};
export const timerText = (data: Data, now: number) => {
  const t = data.timer; if (!t) return '';
  const e = elapsedMs(t, now); const ms = t.targetMin !== null ? Math.max(0, t.targetMin * 6e4 - e) : e;
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${String(m).padStart(2, '0')}`) + `:${String(sec).padStart(2, '0')}`;
};
export { nextSubtask };
