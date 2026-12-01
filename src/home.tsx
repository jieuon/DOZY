import React, { useMemo } from 'react';
import { LuPlay, LuTriangleAlert, LuPlus, LuCircleCheck, LuBookOpen, LuTimer } from 'react-icons/lu';
import { addDays, availToday, blocksFor, dayDiff, DAY, focusedOn, fmtH, fmtHShort, fromMin, isOverdue, parseLocal, progress, rankTasks, remainingMin, startOfWeek, weekRemainingAvail, availUntil } from './logic';
import { useData, useNow } from './store';
import { useUI } from './ctx';
import { Bar, Character, charStateOf, DDay, Ring, timerText } from './ui';
import { TaskRow } from './tasks';

export const HomePage = ({ flash }: { flash: 'alarm' | 'cheer' | null }) => {
  const data = useData(); const now = useNow(1000); const ui = useUI();
  const minuteKey = Math.floor(now.getTime() / 60000);
  const calc = useMemo(() => {
    const ranked = rankTasks(data, now);
    const today = availToday(data, now);
    const week = weekRemainingAvail(data, now);
    const in7 = data.tasks.filter(t => t.status !== 'done' && !isOverdue(t, now) && dayDiff(t.due, now) <= 7);
    const need7 = in7.reduce((a, t) => a + remainingMin(t), 0);
    const avail7 = availUntil(data, addDays(now, 7), now);
    return { ranked, today, week, need7, avail7 };
    // eslint-disable-next-line
  }, [data, minuteKey]);
  const ch = charStateOf(data, now, flash);
  const todayBlocks = blocksFor(now, data.courses, data.events);
  const nowM = now.getHours() * 60 + now.getMinutes();
  const ws = startOfWeek(now);
  const week = Array.from({ length: 7 }, (_, i) => focusedOn(addDays(ws, i), data.sessions));
  const maxW = Math.max(60, ...week);
  const upcoming = data.tasks.filter(t => t.status !== 'done' && dayDiff(t.due, now) <= 7).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  const doing = data.tasks.filter(t => t.status !== 'done').sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
  const over = calc.need7 > calc.avail7;
  const lack = calc.need7 - calc.avail7;
  const empty = data.tasks.length === 0;

  return (
    <div className="grid dash">
      <section className="card c8" aria-labelledby="h-pri">
        <div className="head"><h2 id="h-pri">오늘의 우선순위</h2><button className="link" onClick={() => ui.go('tasks')}>전체 과제</button></div>
        {calc.ranked.length ? <div className="list">{calc.ranked.slice(0, 3).map((r, i) => <TaskRow key={r.task.id} t={r.task} rank={i + 1} reasons={r.reasons} />)}</div>
          : <div className="empty">{empty ? <>아직 과제가 없어요. 첫 과제를 등록해 볼까요?</> : <>남은 과제가 없어요. 오늘은 여유롭게!</>}
            <div className="row" style={{ justifyContent: 'center', marginTop: 12, gap: 8 }}>
              <button className="btn primary" onClick={() => ui.editTask('new')}><LuPlus />과제 추가</button>
              {data.courses.length === 0 && <button className="btn" onClick={() => ui.go('courses')}><LuBookOpen />과목 등록</button>}</div></div>}
      </section>

      <section className="card char-card c4" aria-label="Dozy 상태">
        <Character state={ch.state} reduce={data.prefs.reduceMotion} size={120} />
        <div className="stack" style={{ gap: 8 }}>
          <div className="say">{ch.say}</div>
          {data.timer ? <>
            <div className="mid num">{timerText(data, now.getTime())}</div>
            <button className="btn sm primary" onClick={() => ui.go('focus')}><LuTimer />타이머 보기</button></>
            : <button className="btn sm primary" disabled={!calc.ranked[0]} onClick={() => { const t = calc.ranked[0]?.task; ui.startFocus(t?.id); }}><LuPlay />집중 시작</button>}
        </div>
      </section>

      <section className="card c4" aria-labelledby="h-av">
        <div className="head"><h2 id="h-av">작업 가능 시간</h2></div>
        <div className="row" style={{ alignItems: 'baseline', gap: 6 }}><span className="big num">{fmtHShort(calc.today)}</span><span className="muted">시간</span></div>
        <div className="label">오늘 남은 시간 (수업·일정·수면 제외, 하루 최대 {data.prefs.maxWorkHours}시간)</div>
        <div className="stack" style={{ gap: 6, marginTop: 14 }}>
          <div className="row between small"><span>7일 내 마감 과제의 남은 작업</span><b className="num">{fmtHShort(calc.need7)}h</b></div>
          <Bar value={calc.avail7 ? calc.need7 / calc.avail7 : calc.need7 ? 1 : 0} color={over ? 'var(--bad)' : undefined} thick />
          <div className="row between small muted"><span>7일간 작업 가능</span><span className="num">{fmtHShort(calc.avail7)}h</span></div>
          <div className="row between small muted"><span>이번 주 남은 작업 가능</span><span className="num">{fmtHShort(calc.week)}h</span></div>
        </div>
        {over ? <div className="alert bad" style={{ marginTop: 12 }}><LuTriangleAlert /><div><b>{fmtH(lack)} 부족해요.</b>
          <div className="small">{!data.prefs.weekendWork ? '주말 작업을 켜거나, ' : ''}하루 최대 작업 시간을 늘리거나, 우선순위가 낮은 과제의 범위를 줄여 보세요.</div></div></div>
          : calc.need7 > 0 && <div className="alert ok" style={{ marginTop: 12 }}><LuCircleCheck /><div className="small">여유 {fmtH(calc.avail7 - calc.need7)}. 지금 속도면 마감 안에 끝낼 수 있어요.</div></div>}
      </section>

      <section className="card c4" aria-labelledby="h-dl">
        <div className="head"><h2 id="h-dl">마감 임박</h2><span className="small muted">7일 이내</span></div>
        {upcoming.length ? <div className="stack" style={{ gap: 10 }}>{upcoming.map(t => {
          const c = data.courses.find(x => x.id === t.courseId);
          return <button key={t.id} className="item" style={{ padding: 6, gridTemplateColumns: 'auto minmax(0,1fr) auto' }} onClick={() => ui.openTask(t.id)}>
            <span className="cdot" style={{ background: c?.color ?? 'var(--line)' }} />
            <span className="stack" style={{ gap: 0 }}><span className="t" style={{ fontSize: 14 }}>{t.title}</span>
              <span className="s num">{parseLocal(t.due).getMonth() + 1}/{parseLocal(t.due).getDate()} {t.due.slice(11)} · {Math.round(progress(t) * 100)}%</span></span>
            <DDay task={t} now={now} /></button>; })}</div>
          : <div className="empty">일주일 안에 마감되는 과제가 없어요.</div>}
      </section>

      <section className="card c4" aria-labelledby="h-pg">
        <div className="head"><h2 id="h-pg">과제 진행률</h2></div>
        {doing.length ? <div className="grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 14 }}>{doing.map(t =>
          <button key={t.id} onClick={() => ui.openTask(t.id)} className="stack" style={{ justifyItems: 'center', gap: 6, border: 0, background: 'none', padding: 4 }}>
            <Ring value={progress(t)} size={72} color={data.courses.find(c => c.id === t.courseId)?.color ? undefined : undefined} />
            <span className="small" style={{ textAlign: 'center', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{t.title}</span>
          </button>)}</div> : <div className="empty">진행 중인 과제가 없어요.</div>}
      </section>

      <section className="card c6" aria-labelledby="h-td">
        <div className="head"><h2 id="h-td">오늘의 일정</h2><button className="link" onClick={() => ui.go('calendar')}>캘린더</button></div>
        {todayBlocks.length ? <div className="stack" style={{ gap: 4 }}>{todayBlocks.map(b => {
          const past = b.end <= nowM, cur = b.start <= nowM && nowM < b.end;
          return <div key={b.id} className="row" style={{ gap: 12, padding: '8px 10px', borderRadius: 12, background: cur ? 'var(--soft)' : undefined, opacity: past ? .5 : 1 }}>
            <span className="num small" style={{ width: 92, flex: 'none', fontWeight: 600 }}>{fromMin(b.start)}–{fromMin(b.end)}</span>
            <span className="cdot" style={{ background: b.color ?? 'var(--muted)', borderRadius: b.kind === 'class' ? '50%' : 3 }} />
            <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><b style={{ fontWeight: 600 }}>{b.title}</b> <span className="small muted">{b.sub}</span></span>
            {cur && <span className="chip">지금</span>}</div>; })}</div>
          : <div className="empty">오늘은 수업과 일정이 없어요.</div>}
      </section>

      <section className="card c6" aria-labelledby="h-wk">
        <div className="head"><h2 id="h-wk">이번 주 집중 시간</h2><b className="num">{fmtH(week.reduce((a, b) => a + b, 0))}</b></div>
        <div className="vbars" style={{ height: 160 }}>{week.map((m, i) => {
          const today = i === (now.getDay() + 6) % 7;
          return <div key={i} className={'b' + (today ? ' today' : '')}>
            <span className="v num">{m ? fmtHShort(m) + 'h' : ''}</span>
            <div className="track"><div className="fill" style={{ height: `${(m / maxW) * 100}%`, minHeight: m ? 6 : 0 }} /></div>
            <span className="d">{DAY[i]}</span></div>; })}</div>
      </section>
    </div>
  );
};
