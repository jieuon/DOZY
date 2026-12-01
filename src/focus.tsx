import React, { useEffect, useState } from 'react';
import { LuPlay, LuPause, LuSquare, LuPlus, LuTrash2, LuX, LuCoffee, LuCircleCheck } from 'react-icons/lu';
import type { Session } from './types';
import { addDays, fmtH, hm, isLocked, startOfDay, uid, ymd, DAY, wd } from './logic';
import { discardTimer, pauseTimer, resumeTimer, setDone, startTimer, stopTimer, update, useData, useNow, Finished } from './store';
import { ask, Character, charStateOf, Modal, timerText, toast } from './ui';

export const FocusPage = ({ preset, onFinish }: { preset: { taskId?: string; subtaskId?: string; n: number } | null; onFinish: (f: Finished) => void }) => {
  const data = useData(); const now = useNow(250); const p = data.prefs;
  const [kind, setKind] = useState<'focus' | 'break'>('focus');
  const [min, setMin] = useState<number | null>(p.focusMin);
  const [custom, setCustom] = useState('');
  const [taskId, setTaskId] = useState<string>(preset?.taskId ?? '');
  const [subId, setSubId] = useState<string>(preset?.subtaskId ?? '');
  const [addOpen, setAddOpen] = useState(false);
  useEffect(() => { if (preset) { setKind('focus'); setTaskId(preset.taskId ?? ''); setSubId(preset.subtaskId ?? ''); } }, [preset?.n]);
  const open = data.tasks.filter(t => t.status !== 'done');
  const task = data.tasks.find(t => t.id === taskId);
  const t = data.timer;
  const presets = kind === 'focus' ? [25, 50, 90] : [5, p.breakMin, p.longBreakMin].filter((v, i, a) => a.indexOf(v) === i);
  const ch = charStateOf(data, now, null);
  const today0 = startOfDay(now).getTime();
  const todays = data.sessions.filter(s => s.start >= today0).sort((a, b) => b.start - a.start);
  const focusToday = todays.filter(s => s.kind === 'focus').reduce((a, s) => a + s.minutes, 0);

  const begin = () => {
    const target = min === -1 ? Math.max(1, Math.min(600, parseInt(custom || '0', 10))) : min;
    if (min === -1 && !parseInt(custom || '0', 10)) return toast('시간(분)을 입력해 주세요');
    startTimer({ kind, targetMin: target, taskId: kind === 'focus' ? taskId || undefined : undefined, subtaskId: kind === 'focus' ? subId || undefined : undefined });
  };
  const end = async () => {
    if (!t) return;
    const f = stopTimer(); if (f) { onFinish(f); if (f.minutes < 1) toast('1분 미만이라 기록하지 않았어요'); }
  };
  const cancel = async () => { if (await ask('이번 타이머를 기록하지 않고 취소할까요?', '기록 없이 취소', true)) discardTimer(); };

  const tTask = data.tasks.find(x => x.id === t?.taskId); const tSub = tTask?.subtasks.find(s => s.id === t?.subtaskId);
  return (
    <div className="grid dash">
      <section className="card c7" aria-label="집중 타이머">
        {t ? (
          <div className="timer-face">
            <Character state={ch.state} reduce={p.reduceMotion} size={150} />
            <div className="chip">{t.kind === 'focus' ? '집중' : '휴식'} · {t.targetMin === null ? '자유 타이머' : `${t.targetMin}분`}{t.pausedAt ? ' · 일시정지' : ''}</div>
            <div className="clock num" aria-live="off">{timerText(data, now.getTime())}</div>
            <div className="muted" style={{ textAlign: 'center' }}>{t.kind === 'focus' ? (tTask ? <><b style={{ color: 'var(--ink)' }}>{tTask.title}</b>{tSub ? ` · ${tSub.name}` : ''}</> : '과제 선택 없이 집중 중') : ch.say}</div>
            <div className="row" style={{ marginTop: 8 }}>
              {t.pausedAt ? <button className="btn primary" onClick={resumeTimer}><LuPlay />재개</button> : <button className="btn soft" onClick={pauseTimer}><LuPause />일시정지</button>}
              <button className="btn primary" onClick={end}><LuSquare />종료하고 기록</button>
              <button className="btn icon ghost" aria-label="기록 없이 취소" onClick={cancel}><LuX /></button>
            </div>
            <p className="small muted" style={{ textAlign: 'center', margin: 0 }}>다른 화면으로 가거나 앱을 닫아도 시작 시각 기준으로 이어서 계산돼요.</p>
          </div>
        ) : (
          <div className="stack" style={{ gap: 16 }}>
            <div className="row between wrap">
              <div className="seg"><button className={kind === 'focus' ? 'on' : ''} onClick={() => { setKind('focus'); setMin(p.focusMin); }}>집중</button>
                <button className={kind === 'break' ? 'on' : ''} onClick={() => { setKind('break'); setMin(p.breakMin); }}><LuCoffee style={{ verticalAlign: -2 }} /> 휴식</button></div>
              <span className="small muted num">오늘 집중 {fmtH(focusToday)}</span>
            </div>
            <div className="presets">
              {presets.map(v => <button key={v} className={min === v ? 'on' : ''} onClick={() => setMin(v)}><span className="num">{v}</span><small>분</small></button>)}
              <button className={min === -1 ? 'on' : ''} onClick={() => setMin(-1)}>직접<small>입력</small></button>
              {kind === 'focus' && <button className={min === null ? 'on' : ''} onClick={() => setMin(null)}>자유<small>제한 없음</small></button>}
            </div>
            {min === -1 && <label className="field"><span>시간(분)</span><input type="number" inputMode="numeric" min={1} max={600} value={custom} onChange={e => setCustom(e.target.value)} placeholder="예) 40" /></label>}
            {kind === 'focus' && <div className="f2">
              <label className="field"><span>과제</span><select value={taskId} onChange={e => { setTaskId(e.target.value); setSubId(''); }}>
                <option value="">선택 안 함</option>{open.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
              <label className="field"><span>세부 작업</span><select value={subId} disabled={!task} onChange={e => setSubId(e.target.value)}>
                <option value="">선택 안 함</option>{task?.subtasks.filter(s => s.done < s.target).map(s => <option key={s.id} value={s.id} disabled={isLocked(task, s)}>{s.name} ({s.done}/{s.target}){isLocked(task, s) ? ' · 잠김' : ''}</option>)}</select></label>
            </div>}
            <button className="btn primary" style={{ minHeight: 54, fontSize: 16 }} onClick={begin}><LuPlay />{kind === 'focus' ? '집중 시작' : '휴식 시작'}</button>
          </div>
        )}
      </section>

      <section className="card c5" aria-labelledby="h-log">
        <div className="head"><h2 id="h-log">오늘의 기록</h2><button className="btn sm" onClick={() => setAddOpen(true)}><LuPlus />직접 추가</button></div>
        {todays.length ? <div className="stack" style={{ gap: 2 }}>{todays.map(s => <SessionRow key={s.id} s={s} />)}</div>
          : <div className="empty">아직 기록이 없어요. 타이머를 시작하거나, 놓친 작업 시간을 직접 추가하세요.</div>}
      </section>
      {addOpen && <AddSession onClose={() => setAddOpen(false)} />}
    </div>
  );
};

const SessionRow = ({ s }: { s: Session }) => {
  const data = useData(); const t = data.tasks.find(x => x.id === s.taskId); const sub = t?.subtasks.find(x => x.id === s.subtaskId);
  const c = data.courses.find(x => x.id === (s.courseId ?? t?.courseId));
  const st = new Date(s.start);
  return (
    <div className="row" style={{ padding: '8px 4px', borderBottom: '1px solid var(--line)', gap: 10 }}>
      <span className="num small" style={{ width: 44, fontWeight: 600 }}>{hm(st)}</span>
      <span className="cdot" style={{ background: s.kind === 'break' ? 'var(--line)' : c?.color ?? 'var(--primary)' }} />
      <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {s.kind === 'break' ? '휴식' : t ? `${t.title}${sub ? ' · ' + sub.name : ''}` : '과제 미지정'}{s.manual && <span className="small muted"> · 직접 추가</span>}</span>
      <input aria-label="기록 시간(분)" type="number" min={1} className="num" style={{ width: 72, minHeight: 36, padding: '4px 8px' }} value={s.minutes}
        onChange={e => { const v = Math.max(1, +e.target.value || 1); update(d => { const x = d.sessions.find(y => y.id === s.id); if (x) x.minutes = v; }); }} />
      <span className="small muted">분</span>
      <button className="btn icon sm ghost" aria-label="기록 삭제" onClick={async () => { if (await ask('이 기록을 삭제할까요?', '삭제', true)) update(d => { d.sessions = d.sessions.filter(y => y.id !== s.id); }); }}><LuTrash2 /></button>
    </div>
  );
};

const AddSession = ({ onClose }: { onClose: () => void }) => {
  const data = useData(); const now = new Date();
  const [date, setDate] = useState(ymd(now)); const [time, setTime] = useState(hm(new Date(now.getTime() - 3600e3)));
  const [minutes, setMinutes] = useState(50); const [taskId, setTaskId] = useState(''); const [kind, setKind] = useState<'focus' | 'break'>('focus');
  const save = () => {
    const [y, m, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number);
    const start = new Date(y, m - 1, d, h, mi).getTime();
    const t = data.tasks.find(x => x.id === taskId);
    update(dd => { dd.sessions.push({ id: uid(), kind, taskId: taskId || undefined, courseId: t?.courseId, start, minutes: Math.max(1, minutes), manual: true }); });
    toast('기록을 추가했어요'); onClose();
  };
  return (
    <Modal narrow title="작업 시간 직접 추가" onClose={onClose} footer={<><button className="btn" onClick={onClose}>취소</button><button className="btn primary" onClick={save}>추가</button></>}>
      <div className="seg"><button className={kind === 'focus' ? 'on' : ''} onClick={() => setKind('focus')}>집중</button><button className={kind === 'break' ? 'on' : ''} onClick={() => setKind('break')}>휴식</button></div>
      <div className="f2"><label className="field"><span>날짜</span><input type="date" value={date} max={ymd(now)} onChange={e => setDate(e.target.value)} /></label>
        <label className="field"><span>시작 시각</span><input type="time" value={time} onChange={e => setTime(e.target.value)} /></label></div>
      <label className="field"><span>시간(분)</span><input type="number" min={1} inputMode="numeric" value={minutes} onChange={e => setMinutes(+e.target.value || 0)} /></label>
      {kind === 'focus' && <label className="field"><span>과제</span><select value={taskId} onChange={e => setTaskId(e.target.value)}>
        <option value="">선택 안 함</option>{data.tasks.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select></label>}
    </Modal>
  );
};

/** 타이머가 끝났을 때 */
export const FinishDialog = ({ f, onClose }: { f: Finished; onClose: () => void }) => {
  const data = useData(); const p = data.prefs;
  const t = data.tasks.find(x => x.id === f.taskId); const s = t?.subtasks.find(x => x.id === f.subtaskId);
  const [added, setAdded] = useState(false);
  return (
    <Modal narrow title={f.kind === 'focus' ? (f.completed ? `${f.minutes}분 집중 완료` : `${fmtH(f.minutes)} 기록했어요`) : '휴식 끝'} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>닫기</button>
      {f.kind === 'focus'
        ? <button className="btn primary" onClick={() => { startTimer({ kind: 'break', targetMin: p.breakMin }); onClose(); }}><LuCoffee />{p.breakMin}분 휴식</button>
        : <button className="btn primary" onClick={() => { startTimer({ kind: 'focus', targetMin: p.focusMin, taskId: f.taskId, subtaskId: f.subtaskId }); onClose(); }}><LuPlay />다시 집중</button>}</>}>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 8 }}>
        <Character state={f.completed ? 'alarm' : 'cheer'} reduce={p.reduceMotion} size={128} />
        <p style={{ margin: 0, textAlign: 'center' }}>{f.kind === 'focus' ? (t ? <><b>{t.title}</b>에 기록했어요.</> : '과제 미지정으로 기록했어요.') : `${p.charName}도 충분히 쉬었어요.`}</p>
      </div>
      {t && s && s.done < s.target && <button className="btn soft" disabled={added} onClick={() => { setDone(t.id, s.id, s.done + 1); setAdded(true); }}>
        <LuCircleCheck />{added ? `${s.name} ${s.done}/${s.target}` : `${s.name} 하나 완료 (${s.done} → ${s.done + 1}/${s.target})`}</button>}
    </Modal>
  );
};
export { DAY, wd, addDays };
