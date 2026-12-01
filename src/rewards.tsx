/* 성장 기록: 경험치·레벨·배지. 쉬거나 과제를 못 끝내도 줄어들지 않아요. */
import React from 'react';
import { LuTimer, LuFlame, LuTrophy, LuLayers, LuSunrise, LuMoon, LuCalendarCheck, LuLock } from 'react-icons/lu';
import type { Data } from './types';
import { DAY, fmtH, fmtDue, startOfDay, unitsTotal, wd } from './logic';

export const xpOf = (d: Data) => {
  const focus = d.sessions.filter(s => s.kind === 'focus').reduce((a, s) => a + s.minutes, 0);
  const done = d.tasks.filter(t => t.status === 'done').length;
  const units = d.units.filter(u => u.delta > 0).reduce((a, u) => a + u.delta, 0);
  return { xp: focus + done * 50 + units * 5, focus, done, units };
};
export const levelOf = (xp: number) => {
  const lv = Math.floor(Math.sqrt(xp / 60)) + 1; const cur = 60 * (lv - 1) ** 2, next = 60 * lv ** 2;
  return { lv, cur, next, ratio: (xp - cur) / (next - cur) };
};
const streak = (d: Data) => {
  const days = new Set(d.sessions.filter(s => s.kind === 'focus').map(s => startOfDay(new Date(s.start)).getTime()));
  let best = 0, run = 0, prev = 0;
  for (const t of [...days].sort((a, b) => a - b)) { run = prev && t - prev <= 864e5 * 1.1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
  return best;
};
export interface Badge { id: string; name: string; desc: string; Icon: any; got: boolean; progress?: string }
export const badgesOf = (d: Data): Badge[] => {
  const { focus, done, units } = xpOf(d); const st = streak(d);
  const hours = (h: number) => d.sessions.some(s => s.kind === 'focus' && new Date(s.start).getHours() >= h[0] && new Date(s.start).getHours() < h[1]);
  return [
    { id: 'first', name: '첫 집중', desc: '집중 타이머를 처음 완료했어요', Icon: LuTimer, got: focus > 0 },
    { id: 'h10', name: '10시간 집중', desc: '누적 집중 10시간', Icon: LuTimer, got: focus >= 600, progress: `${Math.min(10, Math.floor(focus / 60))}/10시간` },
    { id: 'h50', name: '50시간 집중', desc: '누적 집중 50시간', Icon: LuFlame, got: focus >= 3000, progress: `${Math.min(50, Math.floor(focus / 60))}/50시간` },
    { id: 'h100', name: '100시간 집중', desc: '누적 집중 100시간', Icon: LuFlame, got: focus >= 6000, progress: `${Math.min(100, Math.floor(focus / 60))}/100시간` },
    { id: 'task1', name: '첫 과제 완료', desc: '과제를 하나 끝냈어요', Icon: LuTrophy, got: done >= 1 },
    { id: 'task10', name: '과제 10개', desc: '과제 10개 완료', Icon: LuTrophy, got: done >= 10, progress: `${Math.min(10, done)}/10개` },
    { id: 'unit50', name: '산출물 50개', desc: '스케치·렌더링·페이지 50개', Icon: LuLayers, got: units >= 50, progress: `${Math.min(50, units)}/50개` },
    { id: 'streak7', name: '7일 연속', desc: '7일 연속 집중 기록', Icon: LuCalendarCheck, got: st >= 7, progress: `최고 ${st}일` },
    { id: 'morning', name: '아침형', desc: '오전 9시 전에 집중', Icon: LuSunrise, got: hours([5, 9] as any) },
    { id: 'night', name: '밤의 작업실', desc: '밤 10시 이후 집중', Icon: LuMoon, got: hours([22, 24] as any) },
  ];
};

export const BadgeGrid = ({ d }: { d: Data }) => (
  <div className="badges">{badgesOf(d).map(b => (
    <div key={b.id} className={'badge' + (b.got ? ' got' : '')} title={b.desc}>
      <span className="bi">{b.got ? <b.Icon /> : <LuLock />}</span>
      <span className="stack" style={{ gap: 0 }}><b>{b.name}</b><span className="small muted">{b.got ? b.desc : b.progress ?? b.desc}</span></span>
    </div>))}</div>
);

export const Achievements = ({ d }: { d: Data }) => {
  const done = d.tasks.filter(t => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  const { xp, focus } = xpOf(d); const L = levelOf(xp);
  return (
    <div className="grid dash">
      <section className="card c4 stack"><span className="label">레벨</span>
        <div className="row" style={{ alignItems: 'baseline', gap: 8 }}><span className="big num">Lv.{L.lv}</span><span className="muted num">{xp.toLocaleString()} XP</span></div>
        <div className="bar thick"><i style={{ width: `${L.ratio * 100}%` }} /></div>
        <span className="small muted num">다음 레벨까지 {L.next - xp} XP · 집중 1분 = 1XP, 과제 완료 50XP, 산출물 1개 5XP</span></section>
      <section className="card c8 stack"><h2>배지</h2><BadgeGrid d={d} /></section>
      <section className="card c12"><div className="head"><h2>완료한 과제</h2><span className="small muted">누적 집중 {fmtH(focus)}</span></div>
        {done.length ? <div className="list">{done.map(t => {
          const c = d.courses.find(x => x.id === t.courseId); const m = d.sessions.filter(s => s.taskId === t.id && s.kind === 'focus').reduce((a, s) => a + s.minutes, 0);
          const at = t.completedAt ? new Date(t.completedAt) : null;
          return <div key={t.id} className="item" style={{ gridTemplateColumns: 'auto minmax(0,1fr) auto' }}>
            <span className="cdot" style={{ background: c?.color ?? 'var(--line)' }} />
            <span className="stack" style={{ gap: 2 }}><span className="t">{t.title}</span><span className="s">{[c?.name, t.project, `산출물 ${unitsTotal(t)}개`, `집중 ${fmtH(m)}`].filter(Boolean).join(' · ')}</span></span>
            <span className="small muted num">{at ? `${at.getMonth() + 1}/${at.getDate()} (${DAY[wd(at)]})` : fmtDue(t.due)}</span></div>; })}</div>
          : <div className="empty">완료한 과제가 여기에 쌓여요.</div>}</section>
    </div>
  );
};
