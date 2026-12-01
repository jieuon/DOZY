/* 알림: 타이머 종료, 마감 임박. 앱(데스크톱 앱은 트레이 포함)이 켜져 있는 동안 보내요. */
import { getData, subscribe } from './store';
import { desk } from './desktop';
import { parseLocal } from './logic';

const KEY = 'dozy:notified';
const sent = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const mark = (k: string) => { const s = sent(); s[k] = Date.now(); for (const x in s) if (Date.now() - s[x] > 30 * 864e5) delete s[x]; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 무시 */ } };

export const notifySupported = () => !!desk || ('Notification' in window);
export const notifyPermission = () => desk ? 'granted' : ('Notification' in window ? Notification.permission : 'denied');
export const askNotify = async () => { if (desk) return 'granted'; if (!('Notification' in window)) return 'denied'; return Notification.requestPermission(); };

export const show = async (title: string, body: string) => {
  if (desk) return desk.notify(title, body);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) return reg.showNotification(title, { body, icon: 'assets/brand/icon-192.png', badge: 'assets/brand/icon-192.png' }); } catch { /* 아래로 */ }
  try { new Notification(title, { body, icon: 'assets/brand/icon-192.png' }); } catch { /* 지원 안 함 */ }
};

const check = () => {
  const d = getData(); const lv = d.prefs.notify; const now = Date.now(); const s = sent();
  const marks = lv === 'low' ? [3] : lv === 'mid' ? [24, 3] : [24, 6, 1];
  for (const t of d.tasks) {
    if (t.status === 'done' || t.sample) continue;
    const left = (parseLocal(t.due).getTime() - now) / 36e5;
    for (const h of marks) {
      const k = `${t.id}:${t.due}:${h}`;
      if (left > 0 && left <= h && !s[k]) { mark(k); show(`마감 ${h}시간 전 · ${t.title}`, h >= 24 ? '내일이 마감이에요. 오늘 계획을 확인해 보세요.' : '곧 마감이에요. 제출 형식과 파일명을 확인하세요.'); break; }
    }
  }
};
export const startNotify = () => { setTimeout(check, 3000); setInterval(check, 60_000); subscribe(() => {}); };
