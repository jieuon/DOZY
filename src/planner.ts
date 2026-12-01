/* 자동 일정 계획: 마감일에서 거꾸로, 실제로 비어 있는 시간에 과제 작업 블록을 배치해요.
 * - 수업·일정·수면 시간, 하루 최대 작업 시간, 휴식 시간, 집중이 잘되는 시간대, 작업 스타일을 반영
 * - 사용자가 캘린더에서 옮긴 블록(pins)은 그대로 두고 먼저 반영
 * - 못 끝낸 작업은 다음 계산 때 남은 시간만큼 자동으로 다시 배치
 */
import type { Data, Task } from './types';
import { addDays, blocksFor, dayDiff, focusedOn, fromMin, isOverdue, isWeekend, nextSubtask, parseLocal, progress, rankTasks, remainingMin, startOfDay, subRatio, toMin, ymd, isLocked } from './logic';

export interface PlanBlock { id: string; taskId: string; date: string; start: number; end: number; label: string; pinned?: boolean; pinId?: string }
export interface Shortage { task: Task; minutes: number }
export interface Conflict { date: string; a: string; b: string; start: number; end: number }
export interface Plan { blocks: PlanBlock[]; shortages: Shortage[]; conflicts: Conflict[]; horizon: number }

type Iv = [number, number];
const HORIZON = 21;
const SNAP = 15;
const PREF: Record<string, Iv> = { morning: [8 * 60, 12 * 60], afternoon: [12 * 60, 18 * 60], evening: [18 * 60, 22 * 60], night: [21 * 60, 26 * 60] };

const subtract = (free: Iv[], busy: Iv[]) => {
  let out = free;
  for (const [bs, be] of busy) {
    const next: Iv[] = [];
    for (const [fs, fe] of out) {
      if (be <= fs || bs >= fe) { next.push([fs, fe]); continue; }
      if (bs > fs) next.push([fs, bs]); if (be < fe) next.push([be, fe]);
    }
    out = next;
  }
  return out.filter(([a, b]) => b - a >= 15);
};

/** 과제의 남은 작업을 세부 작업 순서(선행 작업 먼저)대로 이름표로 나눔 */
const subtaskQueue = (t: Task) => {
  const order: typeof t.subtasks = []; const left = t.subtasks.filter(s => s.done < s.target);
  const seen = new Set<string>(); let guard = 0;
  while (order.length < left.length && guard++ < 50) for (const s of left) {
    if (seen.has(s.id)) continue;
    const dep = t.subtasks.find(x => x.id === s.dependsOn);
    if (!dep || dep.done >= dep.target || seen.has(dep.id)) { order.push(s); seen.add(s.id); }
  }
  const totalH = order.reduce((a, s) => a + (s.hours || 1) * (1 - subRatio(s)), 0) || 1;
  const remain = remainingMin(t);
  return order.map(s => ({ name: s.name, min: remain * ((s.hours || 1) * (1 - subRatio(s))) / totalH }));
};

export const buildPlan = (data: Data, now = new Date()): Plan => {
  const p = data.prefs;
  const wake = toMin(p.wake); let bed = toMin(p.bed); if (bed <= wake) bed += 1440;
  const nowM = now.getHours() * 60 + now.getMinutes();
  const pins = data.pins ?? [];
  const blocks: PlanBlock[] = []; const conflicts: Conflict[] = [];

  // 날짜별 빈 시간
  const days = Array.from({ length: HORIZON }, (_, i) => {
    const d = addDays(startOfDay(now), i); const key = ymd(d);
    const busyBlocks = blocksFor(d, data.courses, data.events).filter(b => b.kind === 'class' || data.events.find(e => e.id === b.id)?.blocksWork);
    // 일정끼리 겹침
    for (let x = 0; x < busyBlocks.length; x++) for (let y = x + 1; y < busyBlocks.length; y++) {
      const A = busyBlocks[x], B = busyBlocks[y];
      if (A.start < B.end && B.start < A.end && (A.kind === 'class' || B.kind === 'class')) conflicts.push({ date: key, a: A.title, b: B.title, start: Math.max(A.start, B.start), end: Math.min(A.end, B.end) });
    }
    let start = wake; if (i === 0) start = Math.max(wake, Math.ceil((nowM + 5) / SNAP) * SNAP);
    const off = isWeekend(d) && !p.weekendWork;
    let free: Iv[] = off || start >= bed ? [] : subtract([[start, bed]], busyBlocks.map(b => [b.start - 0, b.end + 0] as Iv));
    let cap = p.maxWorkHours * 60 - (i === 0 ? focusedOn(d, data.sessions) : 0);
    // 고정 블록 먼저
    for (const pin of pins.filter(x => x.date === key)) {
      const t = data.tasks.find(x => x.id === pin.taskId); if (!t || t.status === 'done') continue;
      const a = toMin(pin.start), b = toMin(pin.end);
      if (i === 0 && b <= nowM) continue;
      blocks.push({ id: 'pin-' + pin.id, pinId: pin.id, taskId: t.id, date: key, start: a, end: b, label: nextSubtask(t)?.name ?? t.title, pinned: true });
      for (const bb of busyBlocks) if (a < bb.end && bb.start < b) conflicts.push({ date: key, a: `${t.title} (옮긴 계획)`, b: bb.title, start: Math.max(a, bb.start), end: Math.min(b, bb.end) });
      free = subtract(free, [[a, b + p.breakMin]]); cap -= b - a;
    }
    return { d, key, free, cap: Math.max(0, cap), off };
  });

  // 우선순위 높은 과제부터
  const ranked = rankTasks(data, now).filter(r => !isOverdue(r.task, now));
  const overdue = data.tasks.filter(t => isOverdue(t, now));
  const shortages: Shortage[] = [];
  const pinnedFuture = (t: Task) => blocks.filter(b => b.taskId === t.id && b.pinned).reduce((a, b) => a + b.end - b.start, 0);

  for (const { task: t } of ranked) {
    let need = Math.max(0, Math.round(remainingMin(t) - pinnedFuture(t)));
    if (need < 15) continue;
    const due = parseLocal(t.due); const lastIdx = Math.min(HORIZON - 1, dayDiff(t.due, now));
    const dueM = due.getHours() * 60 + due.getMinutes();
    const usable = days.slice(0, lastIdx + 1).map((day, idx) => ({ day, idx })).filter(x => x.day.cap >= 15 && x.day.free.length);
    if (!usable.length) { shortages.push({ task: t, minutes: need }); continue; }
    const style = p.style === 'mixed' ? (lastIdx >= 3 ? 'spread' : 'deep') : p.style;
    const order = style === 'deadline' ? [...usable].reverse() : usable;
    const maxBlock = style === 'deep' ? 180 : 120;
    const perDay = style === 'spread' ? Math.max(30, Math.ceil(need / usable.length / SNAP) * SNAP) : Infinity;
    const queue = subtaskQueue(t); let qi = 0, qUsed = 0;
    const labelFor = (min: number) => {
      const names: string[] = []; let m = min;
      while (m > 0 && qi < queue.length) { const take = Math.min(m, queue[qi].min - qUsed); if (!names.includes(queue[qi].name)) names.push(queue[qi].name); m -= take; qUsed += take; if (qUsed >= queue[qi].min - 1) { qi++; qUsed = 0; } }
      return names.join(' → ') || t.title;
    };
    let rounds = 0;
    while (need >= 15 && rounds++ < 6) {
      let placed = false;
      for (const { day, idx } of order) {
        if (need < 15) break;
        let today = 0;
        // 선호 시간대에 가까운 빈 칸부터
        const [ps, pe] = PREF[p.focusTime];
        const slots = [...day.free].sort((a, b) => Math.abs((a[0] + a[1]) / 2 - (ps + pe) / 2) - Math.abs((b[0] + b[1]) / 2 - (ps + pe) / 2));
        for (const s of slots) {
          if (need < 15 || day.cap < 15 || today >= perDay) break;
          let a = s[0], b = s[1];
          if (idx === lastIdx) b = Math.min(b, dueM);
          const len = Math.min(b - a, maxBlock, need, day.cap, perDay - today);
          const snapped = Math.floor(len / SNAP) * SNAP; if (snapped < 30 && snapped < need) continue; if (snapped < 15) continue;
          blocks.push({ id: `${t.id}-${day.key}-${a}`, taskId: t.id, date: day.key, start: a, end: a + snapped, label: labelFor(snapped) });
          day.free = subtract(day.free, [[a, a + snapped + p.breakMin]]); day.cap -= snapped; need -= snapped; today += snapped; placed = true;
        }
      }
      if (!placed) break;
    }
    if (need >= 15) shortages.push({ task: t, minutes: need });
  }
  for (const t of overdue) shortages.push({ task: t, minutes: Math.round(remainingMin(t)) });
  blocks.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  // 매주 반복되는 같은 겹침은 한 번만
  const seen = new Set<string>(); const uniq = conflicts.filter(c => { const [y, m, dd] = c.date.split('-').map(Number); const k = `${c.a}|${c.b}|${new Date(y, m - 1, dd).getDay()}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { blocks, shortages: shortages.filter(s => s.minutes >= 15), conflicts: uniq, horizon: HORIZON };
};

/** 시간 부족을 풀 구체적인 방법 */
export interface Fix { label: string; detail: string; apply?: (d: Data) => void }
export const fixesFor = (data: Data, plan: Plan): Fix[] => {
  const short = plan.shortages.filter(s => !isOverdue(s.task)).reduce((a, s) => a + s.minutes, 0);
  const fixes: Fix[] = [];
  if (!short && !plan.shortages.length) return fixes;
  const p = data.prefs;
  if (short) {
    const lastDue = Math.max(...plan.shortages.map(s => dayDiff(s.task.due)), 1);
    const workDays = Array.from({ length: lastDue + 1 }, (_, i) => addDays(new Date(), i)).filter(d => p.weekendWork || !isWeekend(d)).length || 1;
    const addH = Math.ceil(short / workDays / 30) / 2;
    if (p.maxWorkHours + addH <= 12) fixes.push({ label: `하루 최대 작업 시간 ${p.maxWorkHours} → ${p.maxWorkHours + addH}시간`, detail: `마감 전 ${workDays}일 동안 하루 ${addH}시간씩 더 쓰면 부족분을 채울 수 있어요.`, apply: d => { d.prefs.maxWorkHours = p.maxWorkHours + addH; } });
    if (!p.weekendWork) fixes.push({ label: '주말에도 과제하기', detail: '주말 시간을 계획에 넣어요.', apply: d => { d.prefs.weekendWork = true; } });
  }
  const low = [...plan.shortages].sort((a, b) => a.task.importance - b.task.importance)[0];
  if (low) fixes.push({ label: `'${low.task.title}' 범위 줄이기`, detail: `중요도가 가장 낮은 과제예요. 산출물 수를 줄이거나 교수님께 일정을 여쭤보는 것도 방법이에요.` });
  return fixes;
};
export { fromMin, progress };
