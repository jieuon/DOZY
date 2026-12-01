/* 계정 로그인 + 기기 간 동기화 (Supabase REST)
 * - 모든 변경은 먼저 이 기기에 저장되고, 연결되면 서버로 올라가요 (오프라인에서도 입력 유지).
 * - 다른 기기의 변경은 15초마다, 그리고 앱으로 돌아올 때 가져와요.
 * - 같은 항목을 두 기기에서 고치면 나중에 서버에 도착한 쪽이 남아요.
 */
import { useSyncExternalStore } from 'react';
import type { Data } from './types';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { defaultPrefs } from './logic';
import { getData, replaceAll, subscribe } from './store';

interface AuthSession { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string } }
interface Persist { session: AuthSession | null; since: Record<string, string>; known: Record<string, string> }
export type SyncStatus = 'off' | 'syncing' | 'ok' | 'offline' | 'error';
interface State { status: SyncStatus; email?: string; lastSync?: number; error?: string }

const LS = 'dozy:sync';
const COLS: [table: string, field: 'courses' | 'events' | 'tasks' | 'sessions' | 'units' | 'templates' | 'aiServices' | 'pins'][] = [
  ['courses', 'courses'], ['personal_events', 'events'], ['assignments', 'tasks'], ['focus_sessions', 'sessions'],
  ['unit_logs', 'units'], ['templates', 'templates'], ['ai_services', 'aiServices'], ['plan_pins', 'pins'],
];
const TABLES = [...COLS.map(c => c[0]), 'profiles', 'active_timers'];

/* ---------- 상태 ---------- */
const read = (): Persist => { try { const p = JSON.parse(localStorage.getItem(LS) || ''); return { session: null, since: {}, known: {}, ...p }; } catch { return { session: null, since: {}, known: {} }; } };
let P = read();
const save = () => { try { localStorage.setItem(LS, JSON.stringify(P)); } catch { /* 저장 불가 */ } };
let S: State = { status: P.session ? 'ok' : 'off', email: P.session?.user.email };
const ls = new Set<() => void>();
const set = (s: Partial<State>) => { S = { ...S, ...s }; ls.forEach(f => f()); };
export const useSync = () => useSyncExternalStore(cb => { ls.add(cb); return () => { ls.delete(cb); }; }, () => S);

/* ---------- 키 순서와 상관없이 같은 JSON ---------- */
const canon = (v: any): string => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
};
const idOf = (field: string, x: any) => x.id ?? (field === 'units' ? `u-${x.t}-${x.taskId}` : undefined);
/** 서버에 올릴 항목들 (예시 데이터는 올리지 않음) */
const snapshot = (d: Data) => {
  const m = new Map<string, { table: string; id: string; data: any; json: string }>();
  for (const [table, field] of COLS) for (const x of ((d as any)[field] ?? []) as any[]) {
    if (x.sample) continue; const id = idOf(field, x); if (!id) continue;
    const data = field === 'units' && !x.id ? { ...x, id } : x;
    m.set(`${table}:${id}`, { table, id, data, json: canon(data) });
  }
  m.set('profiles:me', { table: 'profiles', id: 'me', data: d.prefs, json: canon(d.prefs) });
  m.set('active_timers:timer', { table: 'active_timers', id: 'timer', data: { timer: d.timer }, json: canon({ timer: d.timer }) });
  return m;
};

/* ---------- 통신 ---------- */
class Offline extends Error {}
const call = async (path: string, init: RequestInit = {}, auth = true): Promise<any> => {
  const headers: Record<string, string> = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(init.headers as any) };
  if (auth && P.session) headers.Authorization = `Bearer ${P.session.access_token}`;
  let r: Response;
  try { r = await fetch(SUPABASE_URL + path, { ...init, headers }); } catch { throw new Offline('offline'); }
  const text = await r.text(); let body: any = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!r.ok) { const e: any = new Error(body?.msg || body?.message || body?.error_description || body?.error || `HTTP ${r.status}`); e.status = r.status; e.code = body?.error_code || body?.code; throw e; }
  return body;
};
const takeSession = (b: any) => {
  if (!b?.access_token) return false;
  P.session = { access_token: b.access_token, refresh_token: b.refresh_token, expires_at: b.expires_at ?? Math.floor(Date.now() / 1000) + (b.expires_in ?? 3600), user: { id: b.user.id, email: b.user.email } };
  save(); return true;
};
const refresh = async () => {
  if (!P.session) return;
  const b = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: P.session.refresh_token }) }, false);
  takeSession(b);
};
const authed = async (path: string, init: RequestInit = {}) => {
  if (P.session && P.session.expires_at - 60 < Date.now() / 1000) await refresh();
  try { return await call(path, init); }
  catch (e: any) { if (e.status === 401 && P.session) { await refresh(); return call(path, init); } throw e; }
};

/* ---------- 로그인 ---------- */
const KO: Record<string, string> = {
  invalid_credentials: '이메일 또는 비밀번호가 맞지 않아요.', user_already_exists: '이미 가입된 이메일이에요. 로그인해 주세요.',
  email_not_confirmed: '이메일 인증이 필요하게 설정되어 있어요. 관리자(지은)에게 알려 주세요.', weak_password: '비밀번호는 6자 이상으로 해 주세요.',
  email_address_not_authorized: '가입 이메일을 보낼 수 없게 설정되어 있어요. 관리자(지은)에게 알려 주세요.', over_email_send_rate_limit: '잠시 후 다시 시도해 주세요.',
  validation_failed: '이메일 형식을 확인해 주세요.', signup_failed: '가입에 실패했어요. 잠시 후 다시 시도해 주세요.',
};
const ko = (e: any) => e instanceof Offline ? '인터넷에 연결할 수 없어요. 연결을 확인해 주세요.' : KO[e.code] || (/Invalid login/.test(e.message) ? KO.invalid_credentials : /already registered/.test(e.message) ? KO.user_already_exists : /at least 6/.test(e.message) ? KO.weak_password : e.message);
export const signIn = async (email: string, password: string) => {
  try { takeSession(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }, false)); }
  catch (e) { throw new Error(ko(e)); }
  startAfterLogin();
};
export const signUp = async (email: string, password: string) => {
  // 서버 함수가 이메일 확인이 끝난 계정을 만들어 줘요 (무료 플랜은 인증 메일을 친구들에게 못 보내서)
  try { await call('/functions/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) }, false); }
  catch (e) { throw new Error(ko(e)); }
  await signIn(email, password);
};
export const signOut = async () => {
  try { await call('/auth/v1/logout', { method: 'POST' }); } catch { /* 오프라인이어도 로그아웃 */ }
  P = { session: null, since: {}, known: {} }; save(); set({ status: 'off', email: undefined, lastSync: undefined, error: undefined });
};
const startAfterLogin = () => { P.since = {}; P.known = {}; save(); set({ email: P.session!.user.email, status: 'syncing', error: undefined }); syncNow(); };

/* ---------- 가져오기 · 올리기 ---------- */
const pull = async () => {
  const d = structuredClone(getData()); let changed = false;
  const local = snapshot(getData());
  for (const table of TABLES) {
    let since = P.since[table] || '1970-01-01T00:00:00Z';
    for (let page = 0; page < 20; page++) {
      const rows: { id: string; data: any; deleted: boolean; updated_at: string }[] =
        await authed(`/rest/v1/${table}?select=id,data,deleted,updated_at&updated_at=gt.${encodeURIComponent(since)}&order=updated_at.asc&limit=500`);
      for (const r of rows) {
        const key = `${table}:${r.id}`; const l = local.get(key);
        const firstTime = P.known[key] === undefined;
        const dirty = l && P.known[key] !== undefined && l.json !== P.known[key];
        if (!dirty || (firstTime && (table === 'profiles' || table === 'active_timers'))) {
          if (table === 'profiles') { if (!r.deleted) { d.prefs = { ...defaultPrefs(), ...r.data, onboarded: true }; changed = true; } }
          else if (table === 'active_timers') { d.timer = r.deleted ? null : r.data?.timer ?? null; changed = true; }
          else {
            const field = COLS.find(c => c[0] === table)![1]; const arr = ((d as any)[field] ??= []) as any[];
            const i = arr.findIndex(x => idOf(field, x) === r.id);
            if (r.deleted) { if (i >= 0) { arr.splice(i, 1); changed = true; } }
            else { if (i >= 0) arr[i] = r.data; else arr.push(r.data); changed = true; }
          }
          if (r.deleted) delete P.known[key]; else P.known[key] = canon(table === 'profiles' ? { ...defaultPrefs(), ...r.data, onboarded: true } : r.data);
        }
        since = r.updated_at;
      }
      P.since[table] = since;
      if (rows.length < 500) break;
    }
  }
  save();
  if (changed) replaceAll(d);
};
let pushing = false;
const push = async () => {
  if (pushing) return; pushing = true;
  try {
    const snap = snapshot(getData());
    const by = new Map<string, any[]>(); const done: [string, string | null][] = [];
    for (const [key, v] of snap) if (P.known[key] !== v.json) { (by.get(v.table) ?? by.set(v.table, []).get(v.table)!).push({ user_id: P.session!.user.id, id: v.id, data: v.data, deleted: false }); done.push([key, v.json]); }
    for (const key of Object.keys(P.known)) if (!snap.has(key)) {
      const [table, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
      (by.get(table) ?? by.set(table, []).get(table)!).push({ user_id: P.session!.user.id, id, data: {}, deleted: true }); done.push([key, null]);
    }
    for (const [table, rows] of by) for (let i = 0; i < rows.length; i += 200)
      await authed(`/rest/v1/${table}?on_conflict=user_id,id`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 200)) });
    for (const [key, json] of done) { if (json === null) delete P.known[key]; else P.known[key] = json; }
    save();
  } finally { pushing = false; }
};

let running: Promise<void> | null = null;
export const syncNow = () => {
  if (!P.session) return Promise.resolve();
  if (running) return running;
  set({ status: 'syncing' });
  running = (async () => {
    try { await pull(); await push(); set({ status: 'ok', lastSync: Date.now(), error: undefined }); }
    catch (e: any) {
      if (e instanceof Offline) set({ status: 'offline' });
      else if (e.status === 400 || e.status === 401) { set({ status: 'error', error: '로그인이 만료됐어요. 다시 로그인해 주세요.' }); }
      else set({ status: 'error', error: e.message });
    } finally { running = null; }
  })();
  return running;
};

/* ---------- 자동 실행 ---------- */
let pushT: any;
export const startSync = () => {
  subscribe(() => { if (!P.session) return; clearTimeout(pushT); pushT = setTimeout(() => syncNow(), 1200); });
  setInterval(() => { if (P.session && document.visibilityState === 'visible') syncNow(); }, 15000);
  window.addEventListener('focus', () => syncNow());
  window.addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  if (P.session) syncNow();
};
export const isLoggedIn = () => !!P.session;

/* ---------- 첨부 파일 (Supabase Storage, 각자 자기 폴더만) ---------- */
export const currentUserId = () => P.session?.user.id;
const storageFetch = async (path: string, init: RequestInit) => {
  if (!P.session) throw new Error('로그인하면 첨부할 수 있어요.');
  if (P.session.expires_at - 60 < Date.now() / 1000) await refresh();
  let r: Response;
  try { r = await fetch(SUPABASE_URL + '/storage/v1' + path, { ...init, headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${P.session!.access_token}`, ...(init.headers as any) } }); }
  catch { throw new Error('인터넷에 연결할 수 없어요.'); }
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(body?.message || body?.error || `업로드 실패 (${r.status})`);
  return body;
};
export const uploadFile = (path: string, blob: Blob) =>
  storageFetch(`/object/attachments/${path.split('/').map(encodeURIComponent).join('/')}`, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'false' } });
const signCache = new Map<string, { url: string; until: number }>();
export const signedUrl = async (path: string) => {
  const c = signCache.get(path); if (c && c.until > Date.now()) return c.url;
  const b = await storageFetch(`/object/sign/attachments/${path.split('/').map(encodeURIComponent).join('/')}`, { method: 'POST', body: JSON.stringify({ expiresIn: 3600 }), headers: { 'Content-Type': 'application/json' } });
  const url = SUPABASE_URL + '/storage/v1' + (b.signedURL || b.signedUrl);
  signCache.set(path, { url, until: Date.now() + 50 * 60e3 }); return url;
};
export const deleteFile = (path: string) =>
  storageFetch('/object/attachments', { method: 'DELETE', body: JSON.stringify({ prefixes: [path] }), headers: { 'Content-Type': 'application/json' } });
