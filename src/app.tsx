import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LuHouse, LuCalendar, LuBookOpen, LuListTodo, LuTimer, LuChartColumn, LuSofa, LuSettings, LuPlus, LuEllipsis, LuCloudOff } from 'react-icons/lu';
import { UICtx, type Page, type UI } from './ctx';
import { checkTimer, Finished, useData, useNow } from './store';
import { DialogHost, Modal, timerText } from './ui';
import { fmtDate, fmtH } from './logic';
import { desk } from './desktop';
import { HomePage } from './home';
import { TasksPage, TaskDetail, TaskForm } from './tasks';
import { FocusPage, FinishDialog } from './focus';
import { CalendarPage, CoursesPage } from './schedule';
import { InsightsPage } from './insights';
import { AIModal } from './ai';
import { LoginModal, SyncBadge } from './account';
import { startSync } from './sync';
import { PetPrompt } from './petprompt';
import { show, startNotify } from './notify';
import { UpdateBanner } from './update';
startNotify();
startSync();
// 홈 화면 앱(PWA)용 오프라인 캐시: 실제 웹 주소에서만 등록 (미리보기·데스크톱 앱에서는 건너뜀)
try { if (location.protocol === 'https:' && /github\.io$/.test(location.hostname) && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js'); } catch { /* 무시 */ }
import { Onboarding, PrefsPage, RoomPage } from './prefs';
import './styles.css';

const NAV: { id: Page; label: string; Icon: any; sub?: string }[] = [
  { id: 'home', label: '홈', Icon: LuHouse },
  { id: 'calendar', label: '캘린더', Icon: LuCalendar, sub: '시간표와 개인 일정' },
  { id: 'courses', label: '과목', Icon: LuBookOpen, sub: '수업 정보와 과목별 과제' },
  { id: 'tasks', label: '과제', Icon: LuListTodo, sub: '세부 산출물까지 관리' },
  { id: 'focus', label: '집중', Icon: LuTimer, sub: '타이머와 작업 기록' },
  { id: 'insights', label: '통계', Icon: LuChartColumn, sub: '주간·월간 작업 기록' },
  { id: 'room', label: '마이룸', Icon: LuSofa, sub: 'Dozy의 작업실' },
  { id: 'prefs', label: '설정', Icon: LuSettings, sub: '작업 스타일, 테마, 데이터' },
];
const TABS: Page[] = ['home', 'calendar', 'tasks', 'focus'];
const valid = (h: string): Page => (NAV.some(n => n.id === h) ? (h as Page) : 'home');

const App = () => {
  const data = useData(); const now = useNow(1000);
  const [page, setPage] = useState<Page>(() => valid(location.hash.slice(1)));
  const [detail, setDetail] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: string | 'new'; preset?: { courseId?: string } } | null>(null);
  const [focusPreset, setFocusPreset] = useState<{ taskId?: string; subtaskId?: string; n: number } | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [flash, setFlash] = useState<'alarm' | 'cheer' | null>(null);
  const [more, setMore] = useState(false);
  const [ai, setAI] = useState<string | null>(null);
  const [login, setLogin] = useState(false);

  useEffect(() => { const f = () => { setPage(valid(location.hash.slice(1))); window.scrollTo(0, 0); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  useEffect(() => { document.documentElement.dataset.dzTheme = data.prefs.theme; }, [data.prefs.theme]);
  useEffect(() => { desk?.onOpenTask(id => { setDetail(id); }); desk?.onOpenAI?.(id => { setDetail(null); setAI(id); }); }, []);
  const onFinish = useCallback((f: Finished) => {
    if (f.completed) show(f.kind === 'focus' ? `${f.minutes}분 집중 완료` : '휴식 끝', f.kind === 'focus' ? '수고했어요. 잠깐 쉬어 갈까요?' : '다시 집중해 볼까요?');
    setFinished(f); if (f.kind === 'focus') { setFlash(f.completed ? 'alarm' : 'cheer'); setTimeout(() => setFlash(null), 6000); } }, []);
  useEffect(() => { const f = checkTimer(); if (f) onFinish(f); }, [now, onFinish]);
  useEffect(() => { document.title = data.timer ? `${timerText(data, now.getTime())} · DOZY` : 'DOZY'; }, [data, now]);

  const ui: UI = useMemo(() => ({
    go: p => { location.hash = p; setMore(false); },
    openTask: id => setDetail(id),
    editTask: (id, preset) => setForm({ id, preset }),
    openAI: id => setAI(id),
    openLogin: () => setLogin(true),
    startFocus: (taskId, subtaskId) => { setFocusPreset({ taskId, subtaskId, n: Date.now() }); location.hash = 'focus'; },
  }), []);

  if (!data.prefs.onboarded) return <UICtx.Provider value={ui}><Onboarding />{login && <LoginModal onClose={() => setLogin(false)} />}<DialogHost /></UICtx.Provider>;
  const cur = NAV.find(n => n.id === page)!;
  const hi = now.getHours();
  const greet = hi < 5 ? '늦은 밤이에요' : hi < 11 ? '좋은 아침이에요' : hi < 17 ? '좋은 오후예요' : '오늘도 수고했어요';

  return (
    <UICtx.Provider value={ui}>
      <div className="app">
        <nav className="side" aria-label="주요 메뉴">
          <img className="logo" src="assets/brand/logo.png" alt="DOZY" />
          {NAV.map(n => <button key={n.id} className={'nav' + (page === n.id ? ' on' : '')} aria-current={page === n.id ? 'page' : undefined} onClick={() => ui.go(n.id)}><n.Icon />{n.label}
            {n.id === 'focus' && data.timer && <span className="num small" style={{ marginLeft: 'auto', fontWeight: 700 }}>{timerText(data, now.getTime())}</span>}</button>)}
          <div style={{ marginTop: 'auto', display: 'grid', gap: 8 }}><UpdateBanner /><SyncBadge onLogin={() => setLogin(true)} /></div>
        </nav>
        <main className="main">
          <header className="top">
            <div className="grow">
              <h1>{page === 'home' ? `${greet}${data.prefs.name ? `, ${data.prefs.name}님` : ''}` : cur.label}</h1>
              <div className="sub">{page === 'home' ? fmtDate(now) : cur.sub}</div>
            </div>
            <span className="mob-only"><SyncBadge onLogin={() => setLogin(true)} /></span>
            <button className="btn primary desk-only" onClick={() => ui.editTask('new')}><LuPlus />과제 추가</button>
          </header>
          {page === 'home' && <HomePage flash={flash} />}
          {page === 'calendar' && <CalendarPage />}
          {page === 'courses' && <CoursesPage />}
          {page === 'tasks' && <TasksPage />}
          {page === 'focus' && <FocusPage preset={focusPreset} onFinish={onFinish} />}
          {page === 'insights' && <InsightsPage />}
          {page === 'room' && <RoomPage />}
          {page === 'prefs' && <PrefsPage />}
        </main>
        <nav className="tabbar" aria-label="하단 메뉴">
          {TABS.map(id => { const n = NAV.find(x => x.id === id)!; return <button key={id} className={page === id ? 'on' : ''} onClick={() => ui.go(id)}><n.Icon />{id === 'focus' && data.timer ? <span className="num">{timerText(data, now.getTime())}</span> : n.label}</button>; })}
          <button className={!TABS.includes(page) ? 'on' : ''} onClick={() => setMore(true)}><LuEllipsis />더보기</button>
        </nav>
        <button className="fab" aria-label="과제 추가" onClick={() => ui.editTask('new')}><LuPlus /></button>
      </div>
      {more && <Modal narrow title="더보기" onClose={() => setMore(false)}>
        <div className="list">{NAV.filter(n => !TABS.includes(n.id)).map(n => <button key={n.id} className="item" onClick={() => ui.go(n.id)} style={{ gridTemplateColumns: 'auto 1fr' }}><n.Icon style={{ fontSize: 22 }} /><span className="stack" style={{ gap: 0 }}><span className="t">{n.label}</span><span className="s">{n.sub}</span></span></button>)}</div>
      </Modal>}
      {detail && <TaskDetail id={detail} onClose={() => setDetail(null)} />}
      {form && <TaskForm id={form.id} preset={form.preset} onClose={() => setForm(null)} />}
      {login && <LoginModal onClose={() => setLogin(false)} />}
      {ai && <AIModal taskId={ai} onClose={() => setAI(null)} />}
      {finished && <FinishDialog f={finished} onClose={() => setFinished(null)} />}
      <PetPrompt />
      <DialogHost />
    </UICtx.Provider>
  );
};

createRoot(document.getElementById('root')!).render(<App />);
