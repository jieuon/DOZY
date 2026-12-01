import type { Course, Data, PersonalEvent, Prefs, Session, Subtask, Task, Template } from './types';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
export const fromMin = (m: number) => `${pad(Math.floor((m % 1440) / 60))}:${pad(m % 60)}`;
export const wd = (d: Date) => (d.getDay() + 6) % 7;
export const DAY = ['월', '화', '수', '목', '금', '토', '일'];
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const startOfWeek = (d: Date) => addDays(startOfDay(d), -wd(d));
export const parseLocal = (s: string) => {
  const [date, time = '23:59'] = s.split('T');
  const [y, mo, da] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number);
  return new Date(y, mo - 1, da, h, mi);
};
export const fmtH = (min: number) => {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}시간 ${r}분` : `${h}시간`;
};
export const fmtHShort = (min: number) => (Math.round((min / 60) * 10) / 10).toString();
export const fmtDate = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAY[wd(d)]})`;
export const fmtDue = (s: string) => { const d = parseLocal(s); return `${d.getMonth() + 1}/${d.getDate()} (${DAY[wd(d)]}) ${hm(d)}`; };

/* ---------- 진행률 ---------- */
export const subRatio = (s: Subtask) => (s.target <= 0 ? 0 : Math.min(1, s.done / s.target));
export const progress = (t: Task) => {
  if (t.status === 'done') return 1;
  if (!t.subtasks.length) return 0;
  let w = 0, sum = 0;
  for (const s of t.subtasks) { const k = t.weighted ? (s.hours || 1) : 1; w += k; sum += k * subRatio(s); }
  return w ? sum / w : 0;
};
export const estimateOf = (t: Task) => t.estimate || t.subtasks.reduce((a, s) => a + (s.hours || 0), 0) || 2;
export const remainingMin = (t: Task) => (t.status === 'done' ? 0 : estimateOf(t) * 60 * (1 - progress(t)));
export const isLocked = (t: Task, s: Subtask) => {
  if (!s.dependsOn) return false;
  const dep = t.subtasks.find(x => x.id === s.dependsOn);
  return !!dep && dep.done < dep.target;
};
export const nextSubtask = (t: Task) => t.subtasks.find(s => s.done < s.target && !isLocked(t, s));
export const unitsTotal = (t: Task) => t.subtasks.reduce((a, s) => a + s.target, 0);
export const unitsDone = (t: Task) => t.subtasks.reduce((a, s) => a + Math.min(s.done, s.target), 0);

/* ---------- D-Day ---------- */
export const dayDiff = (due: string, now = new Date()) =>
  Math.round((startOfDay(parseLocal(due)).getTime() - startOfDay(now).getTime()) / 864e5);
export const ddayLabel = (due: string, now = new Date()) => {
  const n = dayDiff(due, now);
  return n === 0 ? 'D-Day' : n > 0 ? `D-${n}` : `D+${-n}`;
};
export const isOverdue = (t: Task, now = new Date()) => t.status !== 'done' && parseLocal(t.due).getTime() < now.getTime();
export const urgency = (t: Task, now = new Date()): 'over' | 'hot' | 'soon' | 'calm' => {
  if (isOverdue(t, now)) return 'over';
  const n = dayDiff(t.due, now);
  return n <= 1 ? 'hot' : n <= 3 ? 'soon' : 'calm';
};

/* ---------- 작업 가능 시간 ---------- */
type Iv = [number, number];
const union = (ivs: Iv[]) => {
  const s = ivs.filter(i => i[1] > i[0]).sort((a, b) => a[0] - b[0]);
  const out: Iv[] = [];
  for (const i of s) { const l = out[out.length - 1]; if (l && i[0] <= l[1]) l[1] = Math.max(l[1], i[1]); else out.push([...i] as Iv); }
  return out;
};
export interface Block { start: number; end: number; title: string; kind: 'class' | 'event'; color?: string; sub?: string; id: string; type?: string; ref?: string }
export const blocksFor = (d: Date, courses: Course[], events: PersonalEvent[]): Block[] => {
  const w = wd(d), key = ymd(d), out: Block[] = [];
  for (const c of courses) for (const s of c.slots) if (s.day === w)
    out.push({ id: c.id + s.start, start: toMin(s.start), end: toMin(s.end), title: c.name, kind: 'class', color: c.color, sub: c.room, ref: c.id });
  for (const e of events) {
    const hit = e.repeat === 'weekly' ? e.days.includes(w) : e.date === key;
    if (hit) { let a = toMin(e.start), b = toMin(e.end); if (b <= a) b += 1440;
      out.push({ id: e.id, start: a, end: b, title: e.title, kind: 'event', sub: EVENT_LABEL[e.type], type: e.type }); }
  }
  return out.sort((a, b) => a.start - b.start);
};
export const isWeekend = (d: Date) => wd(d) >= 5;
/** 하루 동안 과제에 쓸 수 있는 분. fromMin이 있으면 그 시각 이후만 계산 */
export const availableMin = (d: Date, data: Data, from?: number) => {
  const p = data.prefs;
  if (isWeekend(d) && !p.weekendWork) return 0;
  let a = toMin(p.wake), b = toMin(p.bed); if (b <= a) b += 1440;
  if (from !== undefined) a = Math.max(a, from);
  if (b <= a) return 0;
  const busy = union(blocksFor(d, data.courses, data.events)
    .filter(x => x.kind === 'class' || data.events.find(e => e.id === x.id)?.blocksWork)
    .map(x => [Math.max(x.start, a), Math.min(x.end, b)] as Iv));
  const free = b - a - busy.reduce((s, i) => s + (i[1] - i[0]), 0);
  let cap = p.maxWorkHours * 60;
  if (from !== undefined) cap -= focusedOn(d, data.sessions);
  return Math.max(0, Math.min(free, cap));
};
export const focusedOn = (d: Date, sessions: Session[]) => {
  const a = startOfDay(d).getTime(), b = a + 864e5;
  return sessions.filter(s => s.kind === 'focus' && s.start >= a && s.start < b).reduce((x, s) => x + s.minutes, 0);
};
const nowMin = (now: Date) => now.getHours() * 60 + now.getMinutes();
export const availToday = (data: Data, now = new Date()) => availableMin(now, data, nowMin(now));
export const availUntil = (data: Data, until: Date, now = new Date()) => {
  let total = availToday(data, now); let d = addDays(startOfDay(now), 1);
  const end = startOfDay(until); let guard = 0;
  while (d.getTime() < end.getTime() && guard++ < 60) { total += availableMin(d, data); d = addDays(d, 1); }
  if (end.getTime() > startOfDay(now).getTime()) {
    // 마감 당일은 마감 시각까지만
    const dueMin = until.getHours() * 60 + until.getMinutes();
    const full = availableMin(end, data);
    const p = data.prefs; let a = toMin(p.wake), b = toMin(p.bed); if (b <= a) b += 1440;
    total += Math.round(full * Math.max(0, Math.min(1, (dueMin - a) / (b - a))));
  }
  return total;
};
export const weekRemainingAvail = (data: Data, now = new Date()) => {
  let total = availToday(data, now);
  for (let i = 1; wd(addDays(now, i)) !== 0 && i < 7; i++) total += availableMin(addDays(now, i), data);
  return total;
};

/* ---------- 우선순위 ---------- */
export interface Ranked { task: Task; score: number; reasons: string[]; loadRatio: number; avail: number; remain: number }
export const rankTasks = (data: Data, now = new Date()): Ranked[] => {
  return data.tasks.filter(t => t.status !== 'done').map(t => {
    const remain = remainingMin(t);
    const avail = isOverdue(t, now) ? 0 : availUntil(data, parseLocal(t.due), now);
    const loadRatio = remain / Math.max(avail, 30);
    const n = dayDiff(t.due, now);
    let score = Math.min(loadRatio, 3) * 40 + t.importance * 10 + t.difficulty * 3;
    if (isOverdue(t, now)) score += 60; else if (n <= 1) score += 30; else if (n <= 3) score += 15;
    const reasons = [isOverdue(t, now) ? '마감 지남' : ddayLabel(t.due, now), `남은 작업 ${fmtH(remain)}`];
    if (t.importance === 3) reasons.push('중요도 높음');
    if (loadRatio > 1 && !isOverdue(t, now)) reasons.push('시간 부족');
    return { task: t, score, reasons, loadRatio, avail, remain };
  }).sort((a, b) => b.score - a.score);
};

/* ---------- 공지 붙여넣기 정리 (규칙 기반) ---------- */
const FORMATS = ['PDF', 'PPTX', 'PPT', 'JPG', 'JPEG', 'PNG', 'MP4', 'MOV', 'AI', 'PSD', 'F3D', 'STEP', 'STP', 'OBJ', 'ZIP', 'DOCX', 'HWP', 'FIG'];
export interface Parsed { title?: string; due?: string; requirements?: string; fileFormat?: string; sizeLimit?: string; submitLink?: string; fileName?: string; subtasks: { name: string; target: number }[]; found: string[] }
export const parseNotice = (text: string, now = new Date()): Parsed => {
  const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean);
  const r: Parsed = { subtasks: [], found: [] };
  const titleLine = lines.find(l => /^(과제명|과제|제목)\s*[:：]/.test(l));
  if (titleLine) r.title = titleLine.replace(/^(과제명|과제|제목)\s*[:：]\s*/, '');
  else if (lines[0]) r.title = lines[0].replace(/^[\[【(].*?[\]】)]\s*/, '').slice(0, 60);
  if (r.title) r.found.push('과제명');
  let mo: number | undefined, da: number | undefined;
  const m1 = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  const m2 = text.match(/(?:^|[^\d])(\d{1,2})\s*[./]\s*(\d{1,2})(?:[^\d]|$)/);
  if (m1) { mo = +m1[1]; da = +m1[2]; } else if (m2 && +m2[1] <= 12 && +m2[2] <= 31) { mo = +m2[1]; da = +m2[2]; }
  if (mo && da) {
    let h = 23, mi = 59;
    const t1 = text.match(/(\d{1,2})\s*:\s*(\d{2})/);
    const t2 = text.match(/(오전|오후|낮|밤)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/);
    if (/자정/.test(text)) { h = 23; mi = 59; }
    else if (t1) { h = +t1[1]; mi = +t1[2]; }
    else if (t2) { h = +t2[2]; mi = t2[3] ? +t2[3] : 0; if ((t2[1] === '오후' || t2[1] === '밤') && h < 12) h += 12; }
    let y = now.getFullYear();
    if (new Date(y, mo - 1, da).getTime() < startOfDay(now).getTime() - 60 * 864e5) y += 1;
    r.due = `${y}-${pad(mo)}-${pad(da)}T${pad(Math.min(h, 23))}:${pad(Math.min(mi, 59))}`;
    r.found.push('마감일');
  }
  const fm = FORMATS.filter(f => new RegExp(`(^|[^A-Za-z])${f}([^A-Za-z]|$)`, 'i').test(text));
  if (fm.length) { r.fileFormat = [...new Set(fm.map(f => (f === 'JPEG' ? 'JPG' : f === 'PPT' && fm.includes('PPTX') ? 'PPTX' : f)))].join(', '); r.found.push('제출 형식'); }
  const sz = text.match(/(\d+(?:\.\d+)?)\s*(MB|GB|KB|메가|기가)/i);
  if (sz) { r.sizeLimit = `${sz[1]}${/기가|GB/i.test(sz[2]) ? 'GB' : /KB/i.test(sz[2]) ? 'KB' : 'MB'}`; r.found.push('용량 제한'); }
  const url = text.match(/https?:\/\/[^\s)]+/);
  if (url) { r.submitLink = url[0]; r.found.push('제출 링크'); }
  const fn = text.match(/파일\s*명\s*[:：]?\s*([^\n]+)/);
  if (fn) { r.fileName = fn[1].trim(); r.found.push('파일명'); }
  const seen = new Set<string>();
  const re = /([가-힣A-Za-z0-9][가-힣A-Za-z0-9 ]{0,18}?)\s*(\d{1,3})\s*(장|개|페이지|쪽|컷|매|p|P|종|점)(?![가-힣A-Za-z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const name = m[1].replace(/^(및|그리고|총|최소|각)\s*/, '').trim();
    if (!name || /^\d/.test(name) || /월|일|시|분|MB|GB/.test(name.slice(-1)) || seen.has(name)) continue;
    seen.add(name); r.subtasks.push({ name, target: Math.min(+m[2], 200) });
  }
  for (const l of lines) {
    const b = l.match(/^(?:[-•*·▪︎◦]|\d+[.)])\s*(.+)$/);
    if (b) { const name = b[1].replace(/\s*\(.*?\)\s*$/, '').slice(0, 30).trim();
      if (name && ![...seen].some(s => name.includes(s)) && !/마감|제출|기한/.test(name)) { seen.add(name); r.subtasks.push({ name, target: 1 }); } }
  }
  if (r.subtasks.length) r.found.push(`세부 작업 ${r.subtasks.length}개`);
  r.requirements = text.trim();
  return r;
};

/* ---------- 템플릿 ---------- */
export const BASE_TEMPLATES: Template[] = [
  { id: 'tpl-product', name: '제품 디자인', subtasks: [
    { name: '아이디어 스케치', target: 3, hours: 3 }, { name: '3D 모델링', target: 1, hours: 6, dep: 0 },
    { name: '뷰포트 이미지', target: 4, hours: 1, dep: 1 }, { name: '제품 상세 이미지', target: 2, hours: 1, dep: 1 },
    { name: 'AI 렌더링', target: 3, hours: 2, dep: 1 }, { name: '인포그래픽 판넬', target: 1, hours: 3 },
    { name: '히어로샷 판넬', target: 1, hours: 2 }, { name: 'PPT', target: 15, hours: 4 },
    { name: '발표 대본', target: 1, hours: 1 }, { name: '최종 PDF 제출', target: 1, hours: 0.5 }] },
  { id: 'tpl-uiux', name: 'UI/UX 디자인', subtasks: [
    { name: '리서치', target: 1, hours: 3 }, { name: '와이어프레임', target: 5, hours: 3 },
    { name: 'UI 디자인', target: 6, hours: 6, dep: 1 }, { name: '프로토타입 연결', target: 1, hours: 2, dep: 2 },
    { name: '사용성 테스트', target: 1, hours: 2, dep: 3 }] },
  { id: 'tpl-3d', name: '3D 모델링', subtasks: [
    { name: '레퍼런스 수집', target: 1, hours: 1 }, { name: '기본 형상 모델링', target: 1, hours: 3 },
    { name: '디테일 모델링', target: 1, hours: 4, dep: 1 }, { name: '뷰포트 이미지', target: 4, hours: 1, dep: 2 },
    { name: '렌더링', target: 3, hours: 2, dep: 2 }] },
  { id: 'tpl-web', name: '웹사이트 제작', subtasks: [
    { name: '기획·구조', target: 1, hours: 2 }, { name: '디자인 시안', target: 3, hours: 5 },
    { name: '개발', target: 1, hours: 8, dep: 1 }, { name: '배포', target: 1, hours: 1, dep: 2 }] },
  { id: 'tpl-ppt', name: '발표 및 PPT', subtasks: [
    { name: '자료 정리', target: 1, hours: 2 }, { name: 'PPT', target: 15, hours: 5 },
    { name: '발표 대본', target: 1, hours: 1, dep: 1 }, { name: '리허설', target: 2, hours: 1, dep: 2 }] },
  { id: 'tpl-research', name: '자료 조사', subtasks: [
    { name: '자료 수집', target: 10, hours: 3 }, { name: '정리', target: 1, hours: 2 }, { name: '인사이트 요약', target: 1, hours: 1, dep: 1 }] },
  { id: 'tpl-report', name: '보고서', subtasks: [
    { name: '개요 작성', target: 1, hours: 1 }, { name: '본문 작성(페이지)', target: 8, hours: 6 },
    { name: '참고문헌', target: 1, hours: 0.5 }, { name: '검토·제출', target: 1, hours: 0.5, dep: 1 }] },
];
export const subtasksFromTemplate = (tp: Template): Subtask[] => {
  const ids = tp.subtasks.map(() => uid());
  return tp.subtasks.map((s, i) => ({ id: ids[i], name: s.name, target: s.target, done: 0, hours: s.hours, dependsOn: s.dep !== undefined ? ids[s.dep] : undefined }));
};
export const templateFromTask = (t: Task, name: string): Template => ({
  id: uid(), name, custom: true,
  subtasks: t.subtasks.map(s => ({ name: s.name, target: s.target, hours: s.hours, dep: s.dependsOn ? t.subtasks.findIndex(x => x.id === s.dependsOn) : undefined })),
});

/* ---------- 상수 ---------- */
export const EVENT_LABEL: Record<string, string> = { work: '아르바이트', appointment: '약속', commute: '이동', meal: '식사', rest: '휴식', personal: '개인 활동', etc: '기타' };
export const STYLE_LABEL = { spread: '분산형', deep: '몰입형', deadline: '마감 집중형', mixed: '혼합형' } as const;
export const STYLE_DESC = {
  spread: '여러 날에 나누어 조금씩', deep: '한 번에 길게 몰입', deadline: '마감이 가까울수록 집중', mixed: '상황에 따라 다르게',
} as const;
export const COURSE_COLORS = ['#F4B4A4', '#F6D58B', '#A8D5B5', '#A6C6EE', '#C7B5EC', '#F2B3CF', '#D2BC9C', '#9FD6D2'];

export const defaultPrefs = (): Prefs => ({
  name: '', style: 'mixed', focusTime: 'evening', wake: '08:00', bed: '01:00', maxWorkHours: 6, weekendWork: true,
  focusMin: 50, breakMin: 10, longBreakMin: 30, split: 'mid', notify: 'mid',
  weeklyGoal: 20, theme: 'cream', reduceMotion: false, charName: 'Dozy', character: 'auto', onboarded: false,
});
export const emptyData = (): Data => ({ v: 1, prefs: defaultPrefs(), courses: [], events: [], tasks: [], sessions: [], units: [], timer: null, templates: [] });

/* ---------- 예시 데이터 ---------- */
export const sampleData = (prefs: Prefs, now = new Date()): Omit<Data, 'prefs' | 'v' | 'timer' | 'templates'> => {
  const C = (name: string, professor: string, room: string, color: string, slots: [number, string, string][]): Course =>
    ({ id: uid(), name, professor, room, color, memo: '', slots: slots.map(([day, start, end]) => ({ day, start, end })), sample: true });
  const courses = [
    C('산업디자인론', '김하늘', '조형관 302', COURSE_COLORS[0], [[0, '10:30', '12:00'], [2, '10:30', '12:00']]),
    C('디지털콘텐츠', '박서연', '디자인관 B104', COURSE_COLORS[3], [[1, '13:00', '15:45']]),
    C('디자인씽킹', '이도윤', '조형관 210', COURSE_COLORS[1], [[3, '09:00', '11:45']]),
    C('유니버설디자인', '최민지', '인문관 401', COURSE_COLORS[2], [[2, '15:00', '16:30'], [4, '15:00', '16:30']]),
    C('3D 모델링', '정우진', '디자인관 실습실', COURSE_COLORS[4], [[4, '09:30', '12:15']]),
  ];
  const E = (title: string, type: PersonalEvent['type'], days: number[], start: string, end: string): PersonalEvent =>
    ({ id: uid(), title, type, repeat: 'weekly', days, start, end, blocksWork: true, sample: true });
  const events = [
    E('카페 아르바이트', 'work', [1, 3], '18:00', '22:00'),
    E('통학', 'commute', [0, 1, 2, 3, 4], '08:50', '09:30'),
    E('저녁 식사', 'meal', [0, 1, 2, 3, 4, 5, 6], '18:30', '19:30'),
    E('필라테스', 'personal', [5], '11:00', '12:00'),
  ];
  const due = (days: number, time = '23:59') => `${ymd(addDays(now, days))}T${time}`;
  const mk = (ci: number, title: string, project: string, dueS: string, importance: 1 | 2 | 3, difficulty: 1 | 2 | 3, estimate: number,
    subs: [string, number, number, number, number?][], extra: Partial<Task> = {}): Task => {
    const ids = subs.map(() => uid());
    return {
      id: uid(), title, courseId: courses[ci].id, project, desc: '', requirements: '', due: dueS, importance, difficulty, estimate,
      status: 'doing', weighted: true, submitLink: '', fileName: '', fileFormat: '', sizeLimit: '', feedback: '',
      subtasks: subs.map(([name, target, done, hours, dep], i) => ({ id: ids[i], name, target, done, hours, dependsOn: dep !== undefined ? ids[dep] : undefined })),
      createdAt: now.getTime() - 7 * 864e5, sample: true, ...extra,
    };
  };
  const tasks: Task[] = [
    mk(0, '무드등 제품 디자인 최종 발표', '재난키트 무드등', due(5), 3, 3, 22, [
      ['아이디어 스케치', 3, 3, 3], ['3D 모델링', 1, 0, 6, 0], ['뷰포트 이미지', 4, 0, 1, 1], ['AI 렌더링', 3, 0, 2, 1],
      ['인포그래픽 판넬', 1, 0, 3], ['히어로샷 판넬', 1, 0, 2, 3], ['PPT', 15, 4, 4], ['발표 대본', 1, 0, 1, 6], ['최종 PDF 제출', 1, 0, 0.5, 6]],
      { requirements: '판넬 2장(A2), PPT 15p 내외, 발표 7분', fileFormat: 'PDF', sizeLimit: '50MB', fileName: '학번_이름_무드등.pdf', feedback: '분리 결합 구조를 단면도로 보여줄 것' }),
    mk(4, 'Fusion 360 의자 모델링', '스툴 리디자인', due(2, '18:00'), 2, 2, 7, [
      ['레퍼런스 조사', 1, 1, 1], ['기본 형상 모델링', 1, 1, 2], ['디테일 모델링', 1, 0, 2, 1], ['뷰포트 이미지', 4, 2, 0.5, 2], ['렌더링', 2, 0, 1.5, 2]],
      { fileFormat: 'F3D, PNG' }),
    mk(1, '인터랙티브 웹 프로토타입', '전시 안내 웹', due(9), 2, 3, 14, [
      ['와이어프레임', 5, 3, 3], ['UI 디자인', 6, 0, 6, 0], ['프로토타입 연결', 1, 0, 3, 1], ['사용성 테스트', 1, 0, 2, 2]]),
    mk(2, '사용자 인터뷰 리포트', '캠퍼스 이동 경험', due(1, '18:00'), 3, 1, 6, [
      ['인터뷰 진행', 5, 5, 2.5], ['인사이트 정리', 1, 1, 1], ['보고서 작성(페이지)', 8, 3, 2.5, 1]], { fileFormat: 'PDF' }),
    mk(3, '유니버설디자인 사례 조사 발표', '생활용품 사례', due(12), 1, 2, 8, [
      ['자료 조사', 6, 2, 3], ['PPT', 12, 0, 4, 0], ['발표 대본', 1, 0, 1, 1]]),
    mk(2, '페르소나 카드 제작', '캠퍼스 이동 경험', due(-5, '23:59'), 2, 1, 3, [['페르소나 카드', 3, 3, 3]],
      { status: 'done', completedAt: now.getTime() - 5 * 864e5 }),
  ];
  // 지난 3주 집중 기록 (결정적 의사난수)
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const sessions: Session[] = []; const units = [] as Data['units'];
  for (let i = 20; i >= 0; i--) {
    const d = addDays(startOfDay(now), -i);
    const count = i === 0 ? 1 : Math.floor(rnd() * 4) + (wd(d) >= 5 ? 0 : 1);
    for (let k = 0; k < count; k++) {
      const t = tasks[Math.floor(rnd() * 5)];
      const hour = [10, 14, 16, 20, 21, 22][Math.floor(rnd() * 6)];
      const start = d.getTime() + hour * 36e5 + Math.floor(rnd() * 40) * 6e4;
      if (start > now.getTime()) continue;
      sessions.push({ id: uid(), kind: 'focus', taskId: t.id, courseId: t.courseId, start, minutes: [25, 50, 50, 90, 40][Math.floor(rnd() * 5)], sample: true });
      if (rnd() > 0.5) units.push({ id: uid(), t: start, taskId: t.id, delta: 1, sample: true });
    }
  }
  return { courses, events, tasks, sessions, units };
};
