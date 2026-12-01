import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Data, Session, Timer } from './types';
import { emptyData, sampleData, uid, defaultPrefs } from './logic';

const KEY = 'dozy:v1';
export let storageOk = true;

const load = (): Data => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const d = JSON.parse(raw); return { ...emptyData(), ...d, prefs: { ...defaultPrefs(), ...d.prefs } }; }
  } catch { storageOk = false; }
  return emptyData();
};

let data: Data = load();
const subs = new Set<() => void>();
let saveT: any;
const persist = () => {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); storageOk = true; } catch { storageOk = false; }
    lastSaved = Date.now(); subs.forEach(f => f());
  }, 30);
};
export let lastSaved = 0;
// 다른 창(데스크톱 캐릭터 창 ↔ 메인 창)에서 저장하면 즉시 반영
try {
  window.addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue) return;
    try { const d = JSON.parse(e.newValue); data = { ...emptyData(), ...d, prefs: { ...defaultPrefs(), ...d.prefs } }; subs.forEach(f => f()); } catch { /* 무시 */ }
  });
} catch { /* 무시 */ }

export const getData = () => data;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** recipe는 복사본(draft)을 직접 고친다 */
export const update = (recipe: (d: Data) => void) => {
  const draft = structuredClone(data); recipe(draft); data = draft; subs.forEach(f => f()); persist();
};
export const replaceAll = (d: Data) => { data = d; subs.forEach(f => f()); persist(); };
export const useData = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => data);

export const useNow = (ms = 1000) => {
  const [now, set] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => set(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
};

/* ---------- 예시 데이터 ---------- */
export const loadSample = () => update(d => {
  const s = sampleData(d.prefs);
  d.courses.push(...s.courses); d.events.push(...s.events); d.tasks.push(...s.tasks); d.sessions.push(...s.sessions); d.units.push(...s.units);
});
export const removeSample = () => update(d => {
  const ids = new Set(d.tasks.filter(t => t.sample).map(t => t.id));
  d.courses = d.courses.filter(c => !c.sample); d.events = d.events.filter(e => !e.sample);
  d.tasks = d.tasks.filter(t => !t.sample); d.sessions = d.sessions.filter(s => !s.sample && !(s.taskId && ids.has(s.taskId)));
  d.units = d.units.filter(u => !u.sample && !ids.has(u.taskId));
  if (d.timer?.taskId && ids.has(d.timer.taskId)) d.timer = null;
});
export const hasSample = (d: Data) => d.courses.some(c => c.sample) || d.tasks.some(t => t.sample);

/* ---------- 세부 작업 수량 ---------- */
export const setDone = (taskId: string, subId: string, value: number) => update(d => {
  const t = d.tasks.find(x => x.id === taskId); const s = t?.subtasks.find(x => x.id === subId);
  if (!t || !s) return;
  const v = Math.max(0, Math.min(s.target, Math.round(value)));
  const delta = v - s.done; if (!delta) return;
  s.done = v; d.units.push({ id: uid(), t: Date.now(), taskId, delta });
  if (t.status === 'todo' && delta > 0) t.status = 'doing';
  const all = t.subtasks.length && t.subtasks.every(x => x.done >= x.target);
  if (all && t.status !== 'done') { t.status = 'done'; t.completedAt = Date.now(); d.lastDone = Date.now(); }
  if (!all && t.status === 'done') { t.status = 'doing'; t.completedAt = undefined; }
});

/* ---------- 집중 타이머 ---------- */
export const elapsedMs = (t: Timer, now = Date.now()) => (t.pausedAt ?? now) - t.startedAt - t.pausedTotal;
export const startTimer = (t: Omit<Timer, 'startedAt' | 'pausedAt' | 'pausedTotal'>) => update(d => {
  if (d.timer) return;
  d.timer = { ...t, startedAt: Date.now(), pausedAt: null, pausedTotal: 0 };
});
export const pauseTimer = () => update(d => { if (d.timer && d.timer.pausedAt === null) d.timer.pausedAt = Date.now(); });
export const resumeTimer = () => update(d => {
  if (d.timer && d.timer.pausedAt !== null) { d.timer.pausedTotal += Date.now() - d.timer.pausedAt; d.timer.pausedAt = null; }
});
export interface Finished { kind: 'focus' | 'break'; minutes: number; taskId?: string; subtaskId?: string; completed: boolean }
const record = (d: Data, t: Timer, minutes: number): Session | null => {
  if (minutes < 1) return null;
  const task = d.tasks.find(x => x.id === t.taskId);
  const s: Session = { id: `t-${t.startedAt}`, kind: t.kind, taskId: t.taskId, subtaskId: t.subtaskId, courseId: task?.courseId, start: t.startedAt, minutes };
  if (d.sessions.some(x => x.id === s.id)) return null;
  d.sessions.push(s); return s;
};
/** 사용자가 종료: 지금까지 시간 기록 */
export const stopTimer = (): Finished | null => {
  const t = data.timer; if (!t) return null;
  const minutes = Math.floor(elapsedMs(t) / 6e4);
  update(d => { record(d, t, minutes); d.timer = null; });
  return { kind: t.kind, minutes, taskId: t.taskId, subtaskId: t.subtaskId, completed: false };
};
export const discardTimer = () => update(d => { d.timer = null; });
/** 목표 시간이 지났으면 자동 완료 (앱을 닫았다 다시 열어도 목표 시간만큼만 기록) */
export const checkTimer = (): Finished | null => {
  const t = data.timer; if (!t || t.targetMin === null || t.pausedAt !== null) return null;
  if (elapsedMs(t) < t.targetMin * 6e4) return null;
  update(d => { record(d, t, t.targetMin!); d.timer = null; if (t.kind === 'focus') d.lastDone = Date.now(); });
  return { kind: t.kind, minutes: t.targetMin, taskId: t.taskId, subtaskId: t.subtaskId, completed: true };
};
