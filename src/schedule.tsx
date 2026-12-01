import React, { useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuPlus, LuTrash2, LuPencil, LuClock, LuMapPin } from 'react-icons/lu';
import type { Course, PersonalEvent } from './types';
import { addDays, blocksFor, COURSE_COLORS, DAY, EVENT_LABEL, fmtH, parseLocal, startOfDay, startOfWeek, toMin, uid, wd, ymd } from './logic';
import { update, useData, useNow } from './store';
import { buildPlan, type PlanBlock } from './planner';
import { fromMin } from './logic';
import { useUI } from './ctx';
import { ask, CourseTag, Modal, toast } from './ui';
import { TaskRow } from './tasks';

/* =================== 캘린더 =================== */
export const CalendarPage = () => {
  const [tab, setTab] = useState<'week' | 'month' | 'events'>('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const [evt, setEvt] = useState<string | 'new' | null>(null);
  const [course, setCourse] = useState<string | null>(null);
  const shift = (n: number) => setAnchor(a => tab === 'month' ? new Date(a.getFullYear(), a.getMonth() + n, 1) : addDays(a, 7 * n));
  const ws = startOfWeek(anchor);
  const title = tab === 'month' ? `${anchor.getFullYear()}년 ${anchor.getMonth() + 1}월` : `${ws.getMonth() + 1}월 ${ws.getDate()}일 – ${addDays(ws, 6).getMonth() + 1}월 ${addDays(ws, 6).getDate()}일`;
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row wrap between">
        <div className="seg">{([['week', '주간 시간표'], ['month', '월간'], ['events', '개인 일정']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
        {tab !== 'events' ? <div className="row">
          <button className="btn icon sm" aria-label="이전" onClick={() => shift(-1)}><LuChevronLeft /></button>
          <b className="num" style={{ minWidth: 150, textAlign: 'center' }}>{title}</b>
          <button className="btn icon sm" aria-label="다음" onClick={() => shift(1)}><LuChevronRight /></button>
          <button className="btn sm" onClick={() => setAnchor(new Date())}>오늘</button></div>
          : <button className="btn primary sm" onClick={() => setEvt('new')}><LuPlus />일정 추가</button>}
      </div>
      {tab === 'week' && <WeekGrid ws={ws} onEvent={setEvt} onCourse={setCourse} />}
      {tab === 'month' && <MonthGrid anchor={anchor} />}
      {tab === 'events' && <EventList onEdit={setEvt} />}
      {tab === 'week' && <div className="row wrap small muted" style={{ gap: 14 }}>
        <span className="row" style={{ gap: 6 }}><i className="cdot" style={{ background: COURSE_COLORS[3] }} />수업</span>
        <span className="row" style={{ gap: 6 }}><i className="cdot" style={{ background: 'var(--surface-2)', border: '1px dashed var(--muted)' }} />개인 일정</span>
        <span className="row" style={{ gap: 6 }}><i className="cdot" style={{ background: 'var(--bad)', borderRadius: 3 }} />과제 마감</span>
        <button className="btn sm ghost" onClick={() => setEvt('new')}><LuPlus />개인 일정</button>
      </div>}
      {evt && <EventForm id={evt} onClose={() => setEvt(null)} />}
      {course && <CourseForm id={course} onClose={() => setCourse(null)} />}
    </div>
  );
};

const HPX = 46;
const lanes = <T extends { start: number; end: number }>(bs: T[]) => {
  const ends: number[] = [];
  const out = bs.map(b => { let l = ends.findIndex(e => e <= b.start); if (l < 0) { l = ends.length; ends.push(b.end); } else ends[l] = b.end; return { b, l }; });
  return out.map(o => ({ ...o, n: Math.max(...out.filter(p => p.b.start < o.b.end && o.b.start < p.b.end).map(p => p.l)) + 1 }));
};
const WeekGrid = ({ ws, onEvent, onCourse }: { ws: Date; onEvent: (id: string) => void; onCourse: (id: string) => void }) => {
  const data = useData(); const now = useNow(60000); const ui = useUI();
  const plan = React.useMemo(() => buildPlan(data, now), [data, now]);
  const [drag, setDrag] = useState<{ b: PlanBlock; x0: number; y0: number; dx: number; dy: number; colW: number } | null>(null);
  const [sel, setSel] = useState<PlanBlock | null>(null);
  const drop = (b: PlanBlock, dx: number, dy: number, colW: number) => {
    const shiftD = Math.round(dx / colW), shiftM = Math.round((dy / HPX) * 60 / 15) * 15;
    const len = b.end - b.start; const [y, m, dd] = b.date.split('-').map(Number);
    const date = ymd(addDays(new Date(y, m - 1, dd), shiftD)); const start = Math.max(0, Math.min(24 * 60 - len, b.start + shiftM));
    update(d => { d.pins ??= []; const v = { taskId: b.taskId, date, start: fromMin(start), end: fromMin(start + len) };
      const i = b.pinId ? d.pins.findIndex(x => x.id === b.pinId) : -1; if (i >= 0) d.pins[i] = { ...d.pins[i], ...v }; else d.pins.push({ id: uid(), ...v }); });
    toast('계획을 옮겼어요. 나머지는 자동으로 다시 맞춰요');
  };
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const all = days.map(d => blocksFor(d, data.courses, data.events));
  const flat = all.flat();
  const h0 = Math.min(8, ...flat.map(b => Math.floor(b.start / 60)));
  const h1 = Math.max(23, ...flat.map(b => Math.ceil(b.end / 60)));
  const hours = Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i);
  const y = (m: number) => (m / 60 - h0) * HPX;
  const H = (h1 - h0) * HPX;
  const todayKey = ymd(now);
  return (
    <div className="card ttwrap" style={{ padding: '12px 12px 16px' }}>
      <div className="tt">
        <div />
        {days.map((d, i) => <div key={i} className={'dh' + (ymd(d) === todayKey ? ' today' : '')}>{DAY[i]}<span className="n num">{d.getDate()}</span></div>)}
        <div className="hcol" style={{ height: H }}>{hours.map(h => <span key={h} className="num" style={{ top: y(h * 60) }}>{h % 24}</span>)}</div>
        {days.map((d, i) => {
          const key = ymd(d); const dues = data.tasks.filter(t => t.status !== 'done' && t.due.slice(0, 10) === key);
          return (
            <div key={i} className={'col' + (key === todayKey ? ' today' : '')} style={{ height: H }}>
              {hours.map(h => <div key={h} className="gl" style={{ top: y(h * 60) }} />)}
              {lanes(all[i]).map(({ b, l, n }) => (
                <button key={b.id} className={'blk ' + b.kind} style={{ left: `calc(${(l / n) * 100}% + 3px)`, width: `calc(${100 / n}% - 6px)`, right: 'auto', top: y(b.start), height: Math.max(20, y(b.end) - y(b.start) - 2), background: b.kind === 'class' ? b.color : undefined, border: b.kind === 'class' ? 0 : undefined, textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => b.kind === 'class' ? onCourse(b.ref!) : onEvent(b.id)}>
                  <b>{b.title}</b>{b.end - b.start >= 60 && <span>{b.sub}</span>}</button>))}
              {plan.blocks.filter(b => b.date === key).map(b => { const t = data.tasks.find(x => x.id === b.taskId); const c = data.courses.find(x => x.id === t?.courseId); const dragging = drag?.b.id === b.id;
                return <div key={b.id} className={'blk plan' + (b.pinned ? ' pinned' : '')} role="button" tabIndex={0} aria-label={`${t?.title} 작업 계획 ${fromMin(b.start)}–${fromMin(b.end)}`}
                  style={{ top: y(b.start), height: Math.max(20, y(b.end) - y(b.start) - 2), borderColor: c?.color, transform: dragging ? `translate(${drag!.dx}px, ${drag!.dy}px)` : undefined, zIndex: dragging ? 5 : 1 }}
                  onPointerDown={e => { (e.currentTarget as Element).setPointerCapture(e.pointerId); setDrag({ b, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, colW: (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().width }); }}
                  onPointerMove={e => drag?.b.id === b.id && setDrag({ ...drag, dx: e.clientX - drag.x0, dy: e.clientY - drag.y0 })}
                  onPointerUp={() => { const g = drag; setDrag(null); if (!g) return; if (Math.abs(g.dx) + Math.abs(g.dy) < 6) setSel(b); else drop(b, g.dx, g.dy, g.colW); }}
                  onKeyDown={e => e.key === 'Enter' && setSel(b)}>
                  <b>{t?.title}</b>{b.end - b.start >= 45 && <span>{b.label}</span>}</div>; })}
              {dues.map(t => { const m = toMin(t.due.slice(11)); return (
                <button key={t.id} className="due" style={{ top: Math.min(H - 24, Math.max(0, y(m) - 22)), border: 0, textAlign: 'left' }} onClick={() => ui.openTask(t.id)} title={t.title}>마감 {t.title}</button>); })}
              {key === todayKey && <div className="now" style={{ top: y(now.getHours() * 60 + now.getMinutes()) }} />}
            </div>);
        })}
      </div>
    </div>
  );
};

const MonthGrid = ({ anchor }: { anchor: Date }) => {
  const data = useData(); const ui = useUI(); const now = useNow(60000);
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = startOfWeek(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const last = cells.findLastIndex(d => d.getMonth() === anchor.getMonth());
  const shown = cells.slice(0, Math.ceil((last + 1) / 7) * 7);
  return (
    <div className="card" style={{ padding: 12 }}>
      <div className="mon">
        {DAY.map(d => <div key={d} className="dh">{d}</div>)}
        {shown.map(d => {
          const key = ymd(d); const dues = data.tasks.filter(t => t.due.slice(0, 10) === key);
          return (
            <div key={key} className={'d' + (d.getMonth() !== anchor.getMonth() ? ' out' : '') + (key === ymd(now) ? ' today' : '')}>
              <span className="n num">{d.getDate()}</span>
              {dues.slice(0, 3).map(t => <button key={t.id} className="ev" title={t.title} onClick={() => ui.openTask(t.id)}
                style={{ background: data.courses.find(c => c.id === t.courseId)?.color ?? 'var(--soft)', border: 0, textAlign: 'left', textDecoration: t.status === 'done' ? 'line-through' : undefined }}>{t.title}</button>)}
              {dues.length > 3 && <span className="small muted">+{dues.length - 3}</span>}
            </div>);
        })}
      </div>
      <p className="small muted" style={{ margin: '10px 4px 0' }}>날짜 칸에는 과제 마감이 과목 색으로 표시돼요.</p>
    </div>
  );
};

const EventList = ({ onEdit }: { onEdit: (id: string) => void }) => {
  const data = useData();
  if (!data.events.length) return <div className="card"><div className="empty">아르바이트, 통학, 식사처럼 반복되는 일정을 넣으면 작업 가능 시간이 정확해져요.</div></div>;
  const sorted = [...data.events].sort((a, b) => (a.repeat === b.repeat ? a.start.localeCompare(b.start) : a.repeat === 'weekly' ? -1 : 1));
  return (
    <div className="card" style={{ padding: 8 }}><div className="list">{sorted.map(e => (
      <button key={e.id} className="item" onClick={() => onEdit(e.id)}>
        <span className="rank" style={{ fontSize: 12, width: 'auto', padding: '0 8px' }}>{EVENT_LABEL[e.type]}</span>
        <span className="stack" style={{ gap: 2 }}><span className="t">{e.title}</span>
          <span className="s num">{e.repeat === 'weekly' ? `매주 ${e.days.map(d => DAY[d]).join('·')}` : e.date} · {e.start}–{e.end}{!e.blocksWork && ' · 작업 시간에 포함'}</span></span>
        <LuPencil className="muted" />
      </button>))}</div></div>
  );
};

const EventForm = ({ id, onClose }: { id: string | 'new'; onClose: () => void }) => {
  const data = useData(); const ex = data.events.find(e => e.id === id);
  const [e, setE] = useState<PersonalEvent>(() => ex ? { ...ex } : { id: uid(), title: '', type: 'work', repeat: 'weekly', days: [wd(new Date())], date: ymd(new Date()), start: '18:00', end: '20:00', blocksWork: true });
  const set = <K extends keyof PersonalEvent>(k: K, v: PersonalEvent[K]) => setE(x => ({ ...x, [k]: v }));
  const save = () => {
    if (!e.title.trim()) return toast('일정 이름을 입력해 주세요');
    if (e.repeat === 'weekly' && !e.days.length) return toast('요일을 하나 이상 골라 주세요');
    update(d => { const i = d.events.findIndex(x => x.id === e.id); const v = { ...e, title: e.title.trim() }; if (i >= 0) d.events[i] = v; else d.events.push(v); });
    toast('일정을 저장했어요'); onClose();
  };
  return (
    <Modal narrow title={ex ? '일정 수정' : '개인 일정 추가'} onClose={onClose} footer={<>
      {ex && <button className="btn ghost danger" onClick={async () => { if (await ask('이 일정을 삭제할까요?', '삭제', true)) { update(d => { d.events = d.events.filter(x => x.id !== e.id); }); onClose(); } }}><LuTrash2 />삭제</button>}
      <span className="grow" /><button className="btn" onClick={onClose}>취소</button><button className="btn primary" onClick={save}>저장</button></>}>
      <label className="field"><span>이름</span><input type="text" value={e.title} onChange={x => set('title', x.target.value)} placeholder="예) 카페 아르바이트" /></label>
      <div className="row wrap">{Object.entries(EVENT_LABEL).map(([k, l]) => <button key={k} className={'chip' + (e.type === k ? ' on' : '')} onClick={() => set('type', k as any)}>{l}</button>)}</div>
      <div className="seg"><button className={e.repeat === 'weekly' ? 'on' : ''} onClick={() => set('repeat', 'weekly')}>매주 반복</button><button className={e.repeat === 'once' ? 'on' : ''} onClick={() => set('repeat', 'once')}>한 번</button></div>
      {e.repeat === 'weekly'
        ? <div className="row wrap">{DAY.map((d, i) => <button key={d} className={'chip' + (e.days.includes(i) ? ' on' : '')} style={{ minWidth: 40, justifyContent: 'center' }} onClick={() => set('days', e.days.includes(i) ? e.days.filter(x => x !== i) : [...e.days, i].sort())}>{d}</button>)}</div>
        : <label className="field"><span>날짜</span><input type="date" value={e.date} onChange={x => set('date', x.target.value)} /></label>}
      <div className="f2"><label className="field"><span>시작</span><input type="time" value={e.start} onChange={x => set('start', x.target.value)} /></label>
        <label className="field"><span>종료</span><input type="time" value={e.end} onChange={x => set('end', x.target.value)} /></label></div>
      <label className="toggle"><span>작업 가능 시간에서 빼기<div className="small muted">끄면 이 시간에도 과제를 할 수 있다고 계산해요 (예: 이동 중 자료 읽기)</div></span>
        <input type="checkbox" checked={e.blocksWork} onChange={x => set('blocksWork', x.target.checked)} /></label>
    </Modal>
  );
};

/* =================== 과목 =================== */
export const CoursesPage = () => {
  const data = useData(); const [edit, setEdit] = useState<string | 'new' | null>(null); const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row between"><span className="muted">{data.courses.length}개 과목</span><button className="btn primary sm" onClick={() => setEdit('new')}><LuPlus />과목 추가</button></div>
      {data.courses.length === 0 ? <div className="card"><div className="empty">과목과 수업 시간을 등록하면 주간 시간표와 작업 가능 시간이 자동으로 계산돼요.</div></div> :
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {data.courses.map(c => {
            const tasks = data.tasks.filter(t => t.courseId === c.id); const openN = tasks.filter(t => t.status !== 'done').length;
            const mins = data.sessions.filter(s => s.kind === 'focus' && (s.courseId === c.id || tasks.some(t => t.id === s.taskId))).reduce((a, s) => a + s.minutes, 0);
            return (
              <button key={c.id} className="card" style={{ textAlign: 'left', display: 'grid', gap: 10, padding: 0, overflow: 'hidden' }} onClick={() => setOpen(c.id)}>
                <div style={{ height: 10, background: c.color }} />
                <div style={{ padding: '4px 18px 18px', display: 'grid', gap: 8 }}>
                  <b style={{ fontSize: 17 }}>{c.name}</b>
                  <span className="small muted">{[c.professor && `${c.professor} 교수`, c.room].filter(Boolean).join(' · ') || '교수·강의실 미입력'}</span>
                  <span className="small num">{c.slots.length ? c.slots.map(s => `${DAY[s.day]} ${s.start}–${s.end}`).join(', ') : '수업 시간 없음'}</span>
                  <div className="row small" style={{ gap: 12 }}><span>진행 중 과제 <b className="num">{openN}</b></span><span>누적 집중 <b className="num">{fmtH(mins)}</b></span></div>
                </div>
              </button>);
          })}
        </div>}
      {open && <CourseDetail id={open} onClose={() => setOpen(null)} onEdit={() => { setEdit(open); setOpen(null); }} />}
      {edit && <CourseForm id={edit} onClose={() => setEdit(null)} />}
    </div>
  );
};

const CourseDetail = ({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: () => void }) => {
  const data = useData(); const ui = useUI(); const c = data.courses.find(x => x.id === id); if (!c) return null;
  const tasks = data.tasks.filter(t => t.courseId === id).sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || a.due.localeCompare(b.due));
  return (
    <Modal title={c.name} onClose={onClose} footer={<><button className="btn" onClick={onEdit}><LuPencil />과목 편집</button><span className="grow" /><button className="btn primary" onClick={() => { onClose(); ui.editTask('new', { courseId: c.id }); }}><LuPlus />이 과목 과제 추가</button></>}>
      <div className="row wrap"><CourseTag course={c} />{c.professor && <span className="chip">{c.professor} 교수</span>}{c.room && <span className="chip"><LuMapPin />{c.room}</span>}</div>
      <div className="row wrap small">{c.slots.map((s, i) => <span key={i} className="chip num"><LuClock />{DAY[s.day]} {s.start}–{s.end}</span>)}</div>
      {c.memo && <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{c.memo}</p>}
      <div className="card" style={{ padding: 6 }}>{tasks.length ? <div className="list">{tasks.map(t => <TaskRow key={t.id} t={t} />)}</div> : <div className="empty">이 과목의 과제가 없어요.</div>}</div>
    </Modal>
  );
};

export const CourseForm = ({ id, onClose }: { id: string | 'new'; onClose: () => void }) => {
  const data = useData(); const ex = data.courses.find(c => c.id === id);
  const [c, setC] = useState<Course>(() => ex ? structuredClone(ex) : { id: uid(), name: '', professor: '', room: '', color: COURSE_COLORS[data.courses.length % COURSE_COLORS.length], memo: '', slots: [{ day: 0, start: '09:00', end: '10:30' }], character: 'auto' });
  const set = <K extends keyof Course>(k: K, v: Course[K]) => setC(x => ({ ...x, [k]: v }));
  const setSlot = (i: number, p: Partial<Course['slots'][number]>) => setC(x => ({ ...x, slots: x.slots.map((s, j) => j === i ? { ...s, ...p } : s) }));
  const save = () => {
    if (!c.name.trim()) return toast('과목명을 입력해 주세요');
    if (c.slots.some(s => toMin(s.end) <= toMin(s.start))) return toast('종료 시간이 시작보다 늦어야 해요');
    update(d => { const i = d.courses.findIndex(x => x.id === c.id); const v = { ...c, name: c.name.trim() }; if (i >= 0) d.courses[i] = v; else d.courses.push(v); });
    toast('과목을 저장했어요'); onClose();
  };
  const remove = async () => {
    if (!(await ask(`'${c.name}' 과목을 삭제할까요? 과제는 '과목 없음'으로 남아요.`, '삭제', true))) return;
    update(d => { d.courses = d.courses.filter(x => x.id !== c.id); d.tasks.forEach(t => { if (t.courseId === c.id) t.courseId = undefined; }); }); onClose();
  };
  return (
    <Modal title={ex ? '과목 편집' : '과목 추가'} onClose={onClose} footer={<>
      {ex && <button className="btn ghost danger" onClick={remove}><LuTrash2 />삭제</button>}<span className="grow" />
      <button className="btn" onClick={onClose}>취소</button><button className="btn primary" onClick={save}>저장</button></>}>
      <label className="field"><span>과목명</span><input type="text" value={c.name} onChange={e => set('name', e.target.value)} placeholder="예) 산업디자인론" /></label>
      <div className="f2"><label className="field"><span>담당 교수</span><input type="text" value={c.professor} onChange={e => set('professor', e.target.value)} /></label>
        <label className="field"><span>강의실</span><input type="text" value={c.room} onChange={e => set('room', e.target.value)} /></label></div>
      <div className="field"><span>과목 컬러 <span className="hint">(전체 테마와 따로 관리돼요)</span></span>
        <div className="row wrap">{COURSE_COLORS.map(col => <button key={col} aria-label={`색 ${col}`} onClick={() => set('color', col)} style={{ width: 36, height: 36, borderRadius: 12, background: col, border: c.color === col ? '3px solid var(--ink)' : '1px solid var(--line)' }} />)}
          <label className="row small" style={{ gap: 6 }}>직접<input type="color" value={c.color} onChange={e => set('color', e.target.value)} style={{ width: 40, height: 36, border: 0, background: 'none' }} /></label></div></div>
      <div className="field"><span>수업 시간 (매주 반복)</span>
        {c.slots.map((s, i) => <div key={i} className="row" style={{ gap: 6 }}>
          <select aria-label="요일" style={{ width: 80 }} value={s.day} onChange={e => setSlot(i, { day: +e.target.value })}>{DAY.map((d, j) => <option key={d} value={j}>{d}</option>)}</select>
          <input type="time" aria-label="시작" value={s.start} onChange={e => setSlot(i, { start: e.target.value })} />
          <input type="time" aria-label="종료" value={s.end} onChange={e => setSlot(i, { end: e.target.value })} />
          <button className="btn icon sm ghost" aria-label="수업 시간 삭제" onClick={() => setC(x => ({ ...x, slots: x.slots.filter((_, j) => j !== i) }))}><LuTrash2 /></button></div>)}
        <button className="btn sm ghost" style={{ justifySelf: 'start' }} onClick={() => setC(x => ({ ...x, slots: [...x.slots, { day: x.slots.at(-1)?.day ?? 0, start: '09:00', end: '10:30' }] }))}><LuPlus />수업 시간 추가</button></div>
      <label className="field"><span>집중할 때 함께할 Dozy</span><select value={c.character ?? 'auto'} onChange={e => set('character', e.target.value as any)}>
        <option value="auto">기본 설정 따르기</option><option value="study">Study Dozy (필기)</option><option value="cozy">Cozy Classic (노트북)</option></select></label>
      <label className="field"><span>수업 메모</span><textarea value={c.memo} onChange={e => set('memo', e.target.value)} /></label>
    </Modal>
  );
};
export { startOfDay, parseLocal };
