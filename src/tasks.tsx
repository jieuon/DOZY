import React, { useMemo, useState } from 'react';
import { LuPlus, LuTrash2, LuPencil, LuPlay, LuMessageSquare, LuLock, LuClipboardPaste, LuCircleCheck, LuRotateCcw, LuLayers, LuArrowRight, LuExternalLink } from 'react-icons/lu';
import type { Subtask, Task } from './types';
import { BASE_TEMPLATES, ddayLabel, estimateOf, fmtDue, fmtH, isLocked, nextSubtask, parseNotice, progress, rankTasks, remainingMin, subRatio, subtasksFromTemplate, templateFromTask, uid, unitsDone, unitsTotal, ymd, addDays } from './logic';
import { setDone, update, useData, useNow } from './store';
import { useUI } from './ctx';
import { Attachments } from './attach';
import { buildPlan } from './planner';
import { fromMin } from './logic';
import { ask, Bar, CourseTag, DDay, Modal, Ring, Stepper, toast } from './ui';

const blank = (courseId?: string): Task => ({
  id: uid(), title: '', courseId, project: '', desc: '', requirements: '', due: `${ymd(addDays(new Date(), 7))}T23:59`,
  importance: 2, difficulty: 2, estimate: 0, status: 'todo', weighted: true, submitLink: '', fileName: '', fileFormat: '', sizeLimit: '',
  feedback: '', subtasks: [], createdAt: Date.now(),
});
const LV = ['낮음', '보통', '높음'];

export const TaskForm = ({ id, preset, onClose }: { id: string | 'new'; preset?: { courseId?: string }; onClose: () => void }) => {
  const data = useData();
  const existing = id !== 'new' ? data.tasks.find(t => t.id === id) : undefined;
  const [t, setT] = useState<Task>(() => existing ? structuredClone(existing) : blank(preset?.courseId ?? data.courses[0]?.id));
  const [paste, setPaste] = useState(''); const [showPaste, setShowPaste] = useState(false);
  const [found, setFound] = useState<string[] | null>(null);
  const [err, setErr] = useState('');
  const set = <K extends keyof Task>(k: K, v: Task[K]) => setT(x => ({ ...x, [k]: v }));
  const setSub = (i: number, patch: Partial<Subtask>) => setT(x => ({ ...x, subtasks: x.subtasks.map((s, j) => j === i ? { ...s, ...patch, done: Math.min(patch.target ?? s.target, s.done) } : s) }));
  const [date, time] = t.due.split('T');
  const templates = [...BASE_TEMPLATES, ...data.templates];

  const applyTemplate = async (tp: typeof templates[number]) => {
    if (t.subtasks.length && !(await ask(`세부 작업을 '${tp.name}' 템플릿으로 바꿀까요?`, '바꾸기'))) return;
    setT(x => ({ ...x, subtasks: subtasksFromTemplate(tp), estimate: 0 }));
  };
  const runParse = () => {
    const p = parseNotice(paste);
    const br = paste.match(/^\s*[\[【(]([^\]】)]+)[\]】)]/);
    const hit = br && data.courses.find(c => br[1].replace(/\s/g, '').includes(c.name.replace(/\s/g, '')));
    if (hit) p.found.unshift('과목');
    setT(x => ({
      ...x, courseId: hit ? hit.id : x.courseId, title: p.title || x.title, due: p.due || x.due, requirements: p.requirements || x.requirements,
      fileFormat: p.fileFormat || x.fileFormat, sizeLimit: p.sizeLimit || x.sizeLimit, submitLink: p.submitLink || x.submitLink, fileName: p.fileName || x.fileName,
      subtasks: x.subtasks.length ? x.subtasks : p.subtasks.map(s => ({ id: uid(), name: s.name, target: s.target, done: 0 })),
    }));
    setFound(p.found); setShowPaste(false);
  };
  const save = () => {
    if (!t.title.trim()) return setErr('과제명을 입력해 주세요.');
    if (!date) return setErr('마감 날짜를 입력해 주세요.');
    const clean: Task = { ...t, title: t.title.trim(), subtasks: t.subtasks.filter(s => s.name.trim()).map(s => ({ ...s, target: Math.max(1, s.target || 1) })) };
    if (clean.status === 'done' && !clean.completedAt) clean.completedAt = Date.now();
    if (clean.status !== 'done') clean.completedAt = undefined;
    update(d => { const i = d.tasks.findIndex(x => x.id === clean.id); if (i >= 0) d.tasks[i] = clean; else d.tasks.push(clean); });
    toast(existing ? '과제를 수정했어요' : '과제를 등록했어요'); onClose();
  };
  const remove = async () => {
    if (!(await ask(`'${t.title}' 과제를 삭제할까요? 집중 기록은 남아요.`, '삭제', true))) return;
    update(d => { d.tasks = d.tasks.filter(x => x.id !== t.id); if (d.timer?.taskId === t.id) d.timer = null; }); toast('삭제했어요'); onClose();
  };
  const saveTpl = () => {
    const name = (t.project || t.title || '내 템플릿').slice(0, 20);
    update(d => { d.templates.push(templateFromTask(t, name)); }); toast(`'${name}' 템플릿으로 저장했어요`);
  };

  return (
    <Modal title={existing ? '과제 수정' : '새 과제'} onClose={onClose} footer={<>
      {existing && <button className="btn danger ghost" onClick={remove}><LuTrash2 />삭제</button>}
      {t.subtasks.length > 0 && <button className="btn ghost" onClick={saveTpl}><LuLayers />템플릿으로 저장</button>}
      <span className="grow" />
      <button className="btn" onClick={onClose}>취소</button>
      <button className="btn primary" onClick={save}>저장</button></>}>
      {!existing && <div className="stack" style={{ gap: 10 }}>
        <div className="row wrap">
          <span className="label">템플릿</span>
          {templates.map(tp => <button key={tp.id} className="chip" onClick={() => applyTemplate(tp)}>{tp.name}</button>)}
        </div>
        <button className="btn soft" onClick={() => setShowPaste(v => !v)}><LuClipboardPaste />교수님 공지 붙여넣고 자동 정리</button>
        {showPaste && <div className="stack" style={{ gap: 8 }}>
          <textarea aria-label="과제 공지" placeholder={'예) [산업디자인론] 최종 과제\n12월 9일 오후 11시 59분까지 PDF로 제출 (50MB 이하)\n아이디어 스케치 3장, 렌더링 3장, PPT 15페이지'} value={paste} onChange={e => setPaste(e.target.value)} />
          <div className="row"><span className="small muted grow">규칙 기반으로 날짜·형식·수량을 찾아요. AI 분석은 아니에요.</span>
            <button className="btn sm primary" disabled={!paste.trim()} onClick={runParse}>정리하기</button></div>
        </div>}
        {found && <div className={'alert ' + (found.length ? 'ok' : 'warn')}><LuCircleCheck />
          <div>{found.length ? <>자동으로 채운 항목: <b>{found.join(', ')}</b>. 저장 전에 맞는지 확인해 주세요.</> : '찾은 정보가 없어요. 직접 입력해 주세요.'}</div></div>}
      </div>}

      <label className="field"><span>과제명 *</span><input type="text" value={t.title} onChange={e => { set('title', e.target.value); setErr(''); }} placeholder="예) 무드등 제품 디자인 최종 발표" /></label>
      <div className="f2">
        <label className="field"><span>과목</span>
          <select value={t.courseId ?? ''} onChange={e => set('courseId', e.target.value || undefined)}>
            <option value="">과목 없음</option>{data.courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="field"><span>프로젝트명</span><input type="text" value={t.project} onChange={e => set('project', e.target.value)} /></label>
      </div>
      <div className="f3">
        <label className="field"><span>마감 날짜 *</span><input type="date" value={date} onChange={e => set('due', `${e.target.value}T${time || '23:59'}`)} /></label>
        <label className="field"><span>마감 시간</span><input type="time" value={time} onChange={e => set('due', `${date}T${e.target.value || '23:59'}`)} /></label>
        <label className="field"><span>예상 작업 시간(시간)</span><input type="number" min={0} step={0.5} inputMode="decimal" value={t.estimate || ''} placeholder={`세부 합계 ${t.subtasks.reduce((a, s) => a + (s.hours || 0), 0)}`} onChange={e => set('estimate', Math.max(0, +e.target.value || 0))} /></label>
      </div>
      <div className="row wrap" style={{ gap: 16 }}>
        <div className="field"><span>중요도</span><div className="seg">{LV.map((l, i) => <button key={l} className={t.importance === i + 1 ? 'on' : ''} onClick={() => set('importance', (i + 1) as 1)}>{l}</button>)}</div></div>
        <div className="field"><span>난이도</span><div className="seg">{['쉬움', '보통', '어려움'].map((l, i) => <button key={l} className={t.difficulty === i + 1 ? 'on' : ''} onClick={() => set('difficulty', (i + 1) as 1)}>{l}</button>)}</div></div>
        <div className="field"><span>상태</span><div className="seg">{([['todo', '시작 전'], ['doing', '진행 중'], ['done', '완료']] as const).map(([k, l]) => <button key={k} className={t.status === k ? 'on' : ''} onClick={() => set('status', k)}>{l}</button>)}</div></div>
      </div>

      <div className="card tint stack" style={{ gap: 4, padding: 14 }}>
        <div className="row between"><b>세부 산출물</b>
          <label className="row small muted" style={{ gap: 6 }}><input type="checkbox" checked={t.weighted} onChange={e => set('weighted', e.target.checked)} />예상 시간으로 가중치</label></div>
        {t.subtasks.length === 0 && <p className="small muted" style={{ margin: '6px 0' }}>스케치 3장, 렌더링 3장처럼 개수로 관리할 작업을 추가하세요.</p>}
        {t.subtasks.map((s, i) => (
          <div key={s.id} className="row wrap" style={{ gap: 6, padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
            <input type="text" aria-label="작업 이름" style={{ flex: '2 1 160px' }} value={s.name} placeholder="작업 이름" onChange={e => setSub(i, { name: e.target.value })} />
            <label className="row small" style={{ flex: '0 0 auto', gap: 4 }}>목표<input type="number" min={1} inputMode="numeric" style={{ width: 70 }} value={s.target} onChange={e => setSub(i, { target: Math.max(1, +e.target.value || 1) })} /></label>
            <label className="row small" style={{ flex: '0 0 auto', gap: 4 }}>시간<input type="number" min={0} step={0.5} inputMode="decimal" style={{ width: 70 }} value={s.hours ?? ''} onChange={e => setSub(i, { hours: e.target.value === '' ? undefined : Math.max(0, +e.target.value) })} /></label>
            <select aria-label="선행 작업" style={{ flex: '1 1 140px' }} value={s.dependsOn ?? ''} onChange={e => setSub(i, { dependsOn: e.target.value || undefined })}>
              <option value="">선행 작업 없음</option>
              {t.subtasks.filter(x => x.id !== s.id && x.dependsOn !== s.id).map(x => <option key={x.id} value={x.id}>{x.name || '이름 없음'} 완료 후</option>)}</select>
            <button className="btn icon sm ghost" aria-label="작업 삭제" onClick={() => setT(x => ({ ...x, subtasks: x.subtasks.filter(y => y.id !== s.id).map(y => y.dependsOn === s.id ? { ...y, dependsOn: undefined } : y) }))}><LuTrash2 /></button>
          </div>))}
        <button className="btn sm ghost" style={{ justifySelf: 'start' }} onClick={() => setT(x => ({ ...x, subtasks: [...x.subtasks, { id: uid(), name: '', target: 1, done: 0 }] }))}><LuPlus />작업 추가</button>
      </div>

      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 600, padding: '6px 0' }}>요구사항 · 제출 정보 · 피드백</summary>
        <div className="stack" style={{ marginTop: 10 }}>
          <label className="field"><span>과제 설명</span><textarea value={t.desc} onChange={e => set('desc', e.target.value)} /></label>
          <label className="field"><span>교수님 요구사항</span><textarea value={t.requirements} onChange={e => set('requirements', e.target.value)} /></label>
          <div className="f2">
            <label className="field"><span>제출 링크</span><input type="url" value={t.submitLink} onChange={e => set('submitLink', e.target.value)} placeholder="https://" /></label>
            <label className="field"><span>제출 파일명</span><input type="text" value={t.fileName} onChange={e => set('fileName', e.target.value)} /></label>
            <label className="field"><span>제출 파일 형식</span><input type="text" value={t.fileFormat} onChange={e => set('fileFormat', e.target.value)} placeholder="PDF, PPTX" /></label>
            <label className="field"><span>파일 용량 제한</span><input type="text" value={t.sizeLimit} onChange={e => set('sizeLimit', e.target.value)} placeholder="50MB" /></label>
          </div>
          <label className="field"><span>교수님 피드백</span><textarea value={t.feedback} onChange={e => set('feedback', e.target.value)} /></label>
          <p className="small muted" style={{ margin: 0 }}>참고 이미지·파일은 과제 상세에서 첨부해요(로그인 필요). AI 대화 링크는 과제 상세의 'AI 작업'에서 저장해요.</p>
        </div>
      </details>
      {err && <div className="alert bad" role="alert">{err}</div>}
    </Modal>
  );
};

export const TaskDetail = ({ id, onClose }: { id: string; onClose: () => void }) => {
  const data = useData(); const now = useNow(30000); const ui = useUI();
  const t = data.tasks.find(x => x.id === id);
  if (!t) return null;
  const course = data.courses.find(c => c.id === t.courseId);
  const p = progress(t); const next = nextSubtask(t);
  const logged = data.sessions.filter(s => s.kind === 'focus' && s.taskId === t.id).reduce((a, s) => a + s.minutes, 0);
  const toggleDone = () => update(d => {
    const x = d.tasks.find(y => y.id === t.id)!;
    if (x.status === 'done') { x.status = 'doing'; x.completedAt = undefined; } else { x.status = 'done'; x.completedAt = Date.now(); d.lastDone = Date.now(); }
  });
  const info: [string, React.ReactNode][] = ([
    ['프로젝트', t.project], ['마감', fmtDue(t.due)], ['교수님 요구사항', t.requirements], ['과제 설명', t.desc],
    ['제출 형식', t.fileFormat], ['용량 제한', t.sizeLimit], ['제출 파일명', t.fileName],
    ['제출 링크', t.submitLink && <a href={t.submitLink} target="_blank" rel="noreferrer">{t.submitLink} <LuExternalLink /></a>], ['교수님 피드백', t.feedback],
  ] as [string, React.ReactNode][]).filter(([, v]) => v);
  return (
    <Modal title={t.title} onClose={onClose} footer={<>
      <button className="btn ghost" onClick={() => { onClose(); ui.editTask(t.id); }}><LuPencil />편집</button>
      <button className="btn ghost" onClick={() => { onClose(); ui.openAI(t.id); }}><LuMessageSquare />AI 작업{t.aiLinks?.length ? ` · 대화 ${t.aiLinks.length}` : ''}</button>
      <span className="grow" />
      <button className="btn" onClick={toggleDone}>{t.status === 'done' ? <><LuRotateCcw />다시 진행</> : <><LuCircleCheck />완료 처리</>}</button>
      {t.status !== 'done' && <button className="btn primary" onClick={() => { onClose(); ui.startFocus(t.id, next?.id); }}><LuPlay />집중 시작</button>}</>}>
      <div className="row wrap"><CourseTag course={course} /><DDay task={t} now={now} /><span className="small muted num">{fmtDue(t.due)}</span></div>
      <div className="row" style={{ gap: 18 }}>
        <Ring value={p} size={88} stroke={10} />
        <div className="stack" style={{ gap: 4 }}>
          <div className="num"><b>{unitsDone(t)}</b><span className="muted"> / {unitsTotal(t)} 산출물 완료</span></div>
          <div className="small muted num">남은 작업 약 {fmtH(remainingMin(t))} · 예상 {estimateOf(t)}시간 · 기록 {fmtH(logged)}</div>
          {next && t.status !== 'done' && <div className="small row" style={{ gap: 4 }}><LuArrowRight />다음 할 일: <b>{next.name}</b></div>}
        </div>
      </div>
      <div className="card" style={{ padding: '4px 16px' }}>
        {t.subtasks.length === 0 && <p className="muted small">세부 작업이 없어요. 편집에서 추가해 보세요.</p>}
        {t.subtasks.map(s => {
          const locked = isLocked(t, s); const dep = t.subtasks.find(x => x.id === s.dependsOn);
          return (
            <div key={s.id} className={'sub' + (locked ? ' locked' : '') + (s.done >= s.target ? ' full' : '')}>
              <div className="stack" style={{ gap: 4 }}>
                <div className="nm">{locked && <LuLock aria-label="잠김" />}{s.done >= s.target && <LuCircleCheck aria-label="완료" />}{s.name}</div>
                <div className="meta num">
                  <span>{Math.round(subRatio(s) * 100)}%</span>{s.hours ? <span>· 예상 {s.hours}시간</span> : null}
                  {dep && <span>· {locked ? `${dep.name} 완료 후 시작` : `${dep.name} 이후`}</span>}
                </div>
              </div>
              <Stepper label={s.name} value={s.done} max={s.target} onChange={v => setDone(t.id, s.id, v)} />
            </div>);
        })}
      </div>
      {t.status !== 'done' && (() => { const nb = buildPlan(data, now).blocks.filter(b => b.taskId === t.id).slice(0, 3);
        return nb.length ? <div className="alert info"><LuArrowRight /><div className="small">다음 작업 계획: {nb.map(b => `${b.date.slice(5).replace('-', '/')} ${fromMin(b.start)}–${fromMin(b.end)}`).join(' · ')}</div></div> : null; })()}
      <Attachments t={t} />
      {info.length > 0 && <div className="card stack" style={{ gap: 10 }}>
        {info.map(([k, v]) => <div key={k}><div className="label">{k}</div><div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{v}</div></div>)}
      </div>}
    </Modal>
  );
};

export const TaskRow = ({ t, rank, reasons }: { t: Task; rank?: number; reasons?: string[] }) => {
  const data = useData(); const now = useNow(60000); const ui = useUI();
  const course = data.courses.find(c => c.id === t.courseId); const next = nextSubtask(t);
  return (
    <button className="item" onClick={() => ui.openTask(t.id)}>
      {rank ? <span className="rank num">{rank}</span> : <Ring value={progress(t)} size={46} stroke={6} />}
      <span className="stack" style={{ gap: 3 }}>
        <span className="t">{t.title}</span>
        <span className="row wrap" style={{ gap: 6 }}>
          {course && <span className="cdot" style={{ background: course.color }} />}
          <span className="s">{reasons ? reasons.join(' · ') : [course?.name, next && t.status !== 'done' ? `다음: ${next.name}` : null, `산출물 ${unitsDone(t)}/${unitsTotal(t)}`].filter(Boolean).join(' · ')}</span>
        </span>
      </span>
      <span className="stack" style={{ gap: 6, justifyItems: 'end' }}><DDay task={t} now={now} />{rank ? <span className="small muted num">{Math.round(progress(t) * 100)}%</span> : null}</span>
    </button>
  );
};

export const TasksPage = () => {
  const data = useData(); const ui = useUI(); const now = useNow(60000);
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  const [sort, setSort] = useState<'rank' | 'due'>('rank');
  const [course, setCourse] = useState<string>('');
  const ranked = useMemo(() => rankTasks(data, now), [data, now]);
  let list = data.tasks.filter(t => (filter === 'all' || (filter === 'done' ? t.status === 'done' : t.status !== 'done')) && (!course || t.courseId === course));
  if (sort === 'rank') { const order = new Map(ranked.map((r, i) => [r.task.id, i])); list = [...list].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999) || a.due.localeCompare(b.due)); }
  else list = [...list].sort((a, b) => a.due.localeCompare(b.due));
  if (filter === 'done') list.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row wrap between">
        <div className="seg">{([['open', '진행 중'], ['done', '완료'], ['all', '전체']] as const).map(([k, l]) =>
          <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l} <span className="num muted">{data.tasks.filter(t => k === 'all' || (k === 'done' ? t.status === 'done' : t.status !== 'done')).length}</span></button>)}</div>
        <div className="seg">{([['rank', '우선순위순'], ['due', '마감순']] as const).map(([k, l]) => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{l}</button>)}</div>
      </div>
      {data.courses.length > 0 && <div className="row wrap">
        <button className={'chip' + (!course ? ' on' : '')} onClick={() => setCourse('')}>모든 과목</button>
        {data.courses.map(c => <button key={c.id} className={'chip' + (course === c.id ? ' on' : '')} onClick={() => setCourse(course === c.id ? '' : c.id)}><span className="cdot" style={{ background: c.color }} />{c.name}</button>)}
      </div>}
      <div className="card" style={{ padding: 8 }}>
        {list.length ? <div className="list">{list.map(t => <TaskRow key={t.id} t={t} />)}</div>
          : <div className="empty" style={{ margin: 8 }}>{filter === 'done' ? '아직 완료한 과제가 없어요.' : '등록된 과제가 없어요.'}<br />
            <button className="btn primary" style={{ marginTop: 12 }} onClick={() => ui.editTask('new', { courseId: course || undefined })}><LuPlus />과제 추가</button></div>}
      </div>
      {sort === 'rank' && filter !== 'done' && <p className="small muted" style={{ margin: 0 }}>우선순위는 남은 작업 시간 ÷ 마감까지 작업 가능 시간, 마감 임박, 중요도, 난이도로 계산해요. {ranked[0] && `지금 1순위: ${ranked[0].task.title} (${ddayLabel(ranked[0].task.due, now)})`}</p>}
    </div>
  );
};
