import React, { useState } from 'react';
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu';
import type { Data, Session } from './types';
import { addDays, DAY, estimateOf, fmtH, fmtHShort, startOfDay, startOfWeek, unitsDone, unitsTotal, wd, ymd } from './logic';
import { useData, useNow } from './store';
import { Bar, Ring } from './ui';
import { Achievements } from './rewards';

const inRange = (s: { start: number } | { t: number }, a: number, b: number) => { const x = 'start' in s ? s.start : s.t; return x >= a && x < b; };
const focusIn = (d: Data, a: number, b: number) => d.sessions.filter(s => s.kind === 'focus' && inRange(s, a, b));
const sum = (ss: Session[]) => ss.reduce((x, s) => x + s.minutes, 0);
const byCourse = (d: Data, ss: Session[]) => {
  const m = new Map<string, number>();
  for (const s of ss) { const cid = s.courseId ?? d.tasks.find(t => t.id === s.taskId)?.courseId ?? ''; m.set(cid, (m.get(cid) ?? 0) + s.minutes); }
  return [...m.entries()].map(([id, min]) => ({ c: d.courses.find(c => c.id === id), min })).sort((a, b) => b.min - a.min);
};
const unitsIn = (d: Data, a: number, b: number) => Math.max(0, d.units.filter(u => inRange(u, a, b)).reduce((x, u) => x + u.delta, 0));
const doneIn = (d: Data, a: number, b: number) => d.tasks.filter(t => t.completedAt && t.completedAt >= a && t.completedAt < b).length;

const CourseBars = ({ rows, total }: { rows: ReturnType<typeof byCourse>; total: number }) => {
  const max = Math.max(1, ...rows.map(r => r.min));
  return rows.length ? <div>{rows.map((r, i) => (
    <div key={i} className="hbar"><span className="n"><i className="cdot" style={{ background: r.c?.color ?? 'var(--line)' }} />{r.c?.name ?? '과목 미지정'}</span>
      <span className="track"><i style={{ width: `${(r.min / max) * 100}%`, background: r.c?.color ?? 'var(--muted)' }} /></span>
      <span className="v num">{fmtHShort(r.min)}h <span className="muted small">{total ? Math.round((r.min / total) * 100) : 0}%</span></span></div>))}</div>
    : <div className="empty">이 기간의 집중 기록이 없어요.</div>;
};

export const InsightsPage = () => {
  const [tab, setTab] = useState<'week' | 'month' | 'ach'>('week'); const [off, setOff] = useState(0); const now = useNow(60000);
  const label = tab === 'week' ? (() => { const ws = addDays(startOfWeek(now), off * 7); return `${ws.getMonth() + 1}/${ws.getDate()} – ${addDays(ws, 6).getMonth() + 1}/${addDays(ws, 6).getDate()}`; })()
    : (() => { const m = new Date(now.getFullYear(), now.getMonth() + off, 1); return `${m.getFullYear()}년 ${m.getMonth() + 1}월`; })();
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row wrap between">
        <div className="seg"><button className={tab === 'week' ? 'on' : ''} onClick={() => { setTab('week'); setOff(0); }}>주간</button><button className={tab === 'month' ? 'on' : ''} onClick={() => { setTab('month'); setOff(0); }}>월간</button><button className={tab === 'ach' ? 'on' : ''} onClick={() => setTab('ach')}>성취</button></div>
        {tab !== 'ach' && <div className="row"><button className="btn icon sm" aria-label="이전" onClick={() => setOff(o => o - 1)}><LuChevronLeft /></button>
          <b className="num" style={{ minWidth: 120, textAlign: 'center' }}>{label}</b>
          <button className="btn icon sm" aria-label="다음" disabled={off >= 0} onClick={() => setOff(o => Math.min(0, o + 1))}><LuChevronRight /></button></div>}
      </div>
      {tab === 'week' ? <Weekly off={off} now={now} /> : tab === 'month' ? <Monthly off={off} now={now} /> : <AchTab />}
    </div>
  );
};

const Weekly = ({ off, now }: { off: number; now: Date }) => {
  const d = useData();
  const ws = addDays(startOfWeek(now), off * 7); const a = ws.getTime(), b = addDays(ws, 7).getTime();
  const ss = focusIn(d, a, b); const total = sum(ss); const prev = sum(focusIn(d, a - 7 * 864e5, a));
  const days = Array.from({ length: 7 }, (_, i) => sum(focusIn(d, addDays(ws, i).getTime(), addDays(ws, i + 1).getTime())));
  const max = Math.max(60, ...days); const goal = d.prefs.weeklyGoal * 60;
  const todayIdx = off === 0 ? wd(now) : -1;
  const active = d.tasks.filter(t => ss.some(s => s.taskId === t.id));
  const doneTasks = d.tasks.filter(t => t.status === 'done' && d.sessions.some(s => s.taskId === t.id && s.kind === 'focus'));
  const ratios = doneTasks.map(t => sum(d.sessions.filter(s => s.taskId === t.id && s.kind === 'focus')) / 60 / estimateOf(t));
  const avgR = ratios.length ? ratios.reduce((x, y) => x + y, 0) / ratios.length : 0;
  const delta = total - prev;
  return (
    <div className="grid dash">
      <div className="kpis c12">
        <div className="kpi"><span className="label">총 집중 시간</span><span className="mid num">{fmtH(total)}</span><span className="small muted num">지난주 대비 {delta >= 0 ? '+' : '−'}{fmtH(Math.abs(delta))}</span></div>
        <div className="kpi"><span className="label">집중 세션</span><span className="mid num">{ss.length}회</span><span className="small muted">평균 {ss.length ? Math.round(total / ss.length) : 0}분</span></div>
        <div className="kpi"><span className="label">완료한 과제</span><span className="mid num">{doneIn(d, a, b)}개</span></div>
        <div className="kpi"><span className="label">완료한 산출물</span><span className="mid num">{unitsIn(d, a, b)}개</span><span className="small muted">스케치·렌더링·페이지 등</span></div>
      </div>
      <section className="card c8"><div className="head"><h2>요일별 작업 시간</h2><span className="small muted">단위: 시간</span></div>
        <div className="vbars">{days.map((m, i) => <div key={i} className={'b' + (i === todayIdx ? ' today' : '')}>
          <span className="v num">{m ? fmtHShort(m) : '0'}</span>
          <div className="track"><div className="fill" style={{ height: `${(m / max) * 100}%`, minHeight: m ? 6 : 2 }} /></div>
          <span className="d">{DAY[i]}</span></div>)}</div></section>
      <section className="card c4"><div className="head"><h2>주간 목표</h2><span className="small muted num">목표 {d.prefs.weeklyGoal}시간</span></div>
        <div className="row" style={{ gap: 16 }}><Ring value={total / goal} size={104} stroke={11} />
          <div className="stack" style={{ gap: 4 }}><b className="num">{fmtH(total)}</b><span className="small muted">{total >= goal ? '목표 달성!' : `${fmtH(goal - total)} 남았어요`}</span></div></div>
        <p className="small muted" style={{ marginBottom: 0 }}>목표는 설정에서 바꿀 수 있어요. 쉬어도 기록은 사라지지 않아요.</p></section>
      <section className="card c6"><div className="head"><h2>과목별 작업 시간</h2></div><CourseBars rows={byCourse(d, ss)} total={total} /></section>
      <section className="card c6"><div className="head"><h2>과목별 산출물 체크</h2></div>
        {d.courses.length ? d.courses.map(c => { const ts = d.tasks.filter(t => t.courseId === c.id && t.status !== 'done'); const tot = ts.reduce((x, t) => x + unitsTotal(t), 0), dn = ts.reduce((x, t) => x + unitsDone(t), 0);
          return <div key={c.id} className="hbar"><span className="n"><i className="cdot" style={{ background: c.color }} />{c.name}</span><Bar value={tot ? dn / tot : 0} color={c.color} thick /><span className="v num">{dn}/{tot}</span></div>; })
          : <div className="empty">과목을 등록하면 볼 수 있어요.</div>}</section>
      <section className="card c12"><div className="head"><h2>계획 대비 실제 작업량</h2><span className="small muted">위: 예상 · 아래: 실제 (누적)</span></div>
        {active.length ? active.map(t => { const real = sum(d.sessions.filter(s => s.taskId === t.id && s.kind === 'focus')) / 60, est = estimateOf(t); const mx = Math.max(real, est, 1);
          return <div key={t.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}><div className="row between small"><b style={{ fontWeight: 600 }}>{t.title}</b><span className="num muted">예상 {est}h · 실제 {real.toFixed(1)}h</span></div>
            <div className="stack" style={{ gap: 4, marginTop: 6 }}><Bar value={est / mx} color="color-mix(in srgb, var(--muted) 45%, transparent)" /><Bar value={real / mx} color={real > est ? 'var(--bad)' : 'var(--primary)'} /></div></div>; })
          : <div className="empty">이 주에 기록된 과제 작업이 없어요.</div>}
        <div className="alert info" style={{ marginTop: 12 }}>
          {ratios.length < 5 ? <>작업 시간 예측 보정은 데이터를 모으는 중이에요 ({ratios.length}/5개 과제 완료). 완료한 과제가 5개 쌓이면 보여드릴게요.</>
            : <>완료한 과제 {ratios.length}개 기준, 실제 작업 시간은 예상의 평균 <b>{avgR.toFixed(1)}배</b>였어요.</>}</div></section>
    </div>
  );
};

const Monthly = ({ off, now }: { off: number; now: Date }) => {
  const d = useData();
  const m0 = new Date(now.getFullYear(), now.getMonth() + off, 1); const m1 = new Date(m0.getFullYear(), m0.getMonth() + 1, 1);
  const a = m0.getTime(), b = m1.getTime(); const ss = focusIn(d, a, b); const total = sum(ss);
  const nDays = Math.round((b - a) / 864e5);
  const per = Array.from({ length: nDays }, (_, i) => sum(focusIn(d, addDays(m0, i).getTime(), addDays(m0, i + 1).getTime())));
  const mx = Math.max(1, ...per);
  const lead = wd(m0);
  const wdTot = Array(7).fill(0); const hrTot = Array(24).fill(0);
  for (const s of ss) { const t = new Date(s.start); wdTot[wd(t)] += s.minutes; hrTot[t.getHours()] += s.minutes; }
  const bestWd = wdTot.indexOf(Math.max(...wdTot)); const bestH = hrTot.indexOf(Math.max(...hrTot));
  const goal = (d.prefs.weeklyGoal * 60 * nDays) / 7;
  const level = (m: number) => (m === 0 ? 0 : m < mx * 0.25 ? 1 : m < mx * 0.5 ? 2 : m < mx * 0.75 ? 3 : 4);
  const shade = ['var(--surface-2)', 'color-mix(in srgb, var(--primary) 22%, var(--surface))', 'color-mix(in srgb, var(--primary) 45%, var(--surface))', 'color-mix(in srgb, var(--primary) 70%, var(--surface))', 'var(--primary)'];
  const todayKey = ymd(now);
  return (
    <div className="grid dash">
      <div className="kpis c12">
        <div className="kpi"><span className="label">총 집중 시간</span><span className="mid num">{fmtH(total)}</span></div>
        <div className="kpi"><span className="label">완료 과제 · 산출물</span><span className="mid num">{doneIn(d, a, b)} · {unitsIn(d, a, b)}</span></div>
        <div className="kpi"><span className="label">가장 집중한 요일</span><span className="mid">{total ? `${DAY[bestWd]}요일` : '–'}</span></div>
        <div className="kpi"><span className="label">가장 집중한 시간대</span><span className="mid num">{total ? `${bestH}–${bestH + 1}시` : '–'}</span></div>
      </div>
      <section className="card c7"><div className="head"><h2>월간 작업 히트맵</h2>
        <div className="legend">적음{shade.map((c, i) => <i key={i} style={{ background: c }} />)}많음</div></div>
        <div className="heat">{DAY.map(x => <div key={x} className="dh">{x}</div>)}
          {Array.from({ length: lead }, (_, i) => <div key={'p' + i} className="c out" />)}
          {per.map((m, i) => { const dt = addDays(m0, i); const lv = level(m);
            return <div key={i} className="c num" title={`${dt.getMonth() + 1}/${dt.getDate()} ${fmtH(m)}`} aria-label={`${dt.getDate()}일 ${fmtH(m)}`}
              style={{ background: shade[lv], color: lv >= 3 ? 'var(--on-primary)' : 'var(--ink)', outline: ymd(dt) === todayKey ? '2px solid var(--accent)' : undefined }}>{dt.getDate()}</div>; })}</div></section>
      <section className="card c5"><div className="head"><h2>월간 목표</h2><span className="small muted num">주 {d.prefs.weeklyGoal}시간 기준 {Math.round(goal / 60)}시간</span></div>
        <div className="row" style={{ alignItems: 'baseline', gap: 6 }}><span className="big num">{Math.round((total / goal) * 100)}%</span><span className="muted num">{fmtH(total)}</span></div>
        <div style={{ margin: '12px 0 18px' }}><Bar value={total / goal} thick /></div>
        <div className="head" style={{ marginBottom: 6 }}><h3>과목별 비율</h3></div><CourseBars rows={byCourse(d, ss)} total={total} /></section>
    </div>
  );
};
export { startOfDay };

const AchTab = () => { const d = useData(); return <Achievements d={d} />; };
