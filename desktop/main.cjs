// DOZY 데스크톱 앱 (macOS · Windows)
// - 메인 창을 닫아도 앱은 메뉴바/트레이에 남고, 투명한 Dozy 창이 다른 프로그램 위에 떠 있어요.
// - 트레이 메뉴의 '종료'를 눌러야 완전히 꺼져요.
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, Notification, powerMonitor, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const DIST = path.join(__dirname, '..', 'dist');
const SIZES = { s: 96, m: 128, l: 168 };
const isMac = process.platform === 'darwin';

let main = null, pet = null, tray = null, quitting = false, saveT = null;
let cfg = { x: null, y: null, size: 'm', opacity: 1, alwaysOnTop: true, clickThrough: false, petVisible: false, petAsked: false, openAtLogin: false };
const cfgPath = () => path.join(app.getPath('userData'), 'desktop.json');
const loadCfg = () => { try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgPath(), 'utf8')) }; } catch { /* 처음 실행 */ } };
const saveCfg = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.writeFileSync(cfgPath(), JSON.stringify(cfg)); } catch { /* 무시 */ } }, 300); };

const petBox = () => { const s = SIZES[cfg.size] || 128; return { w: Math.max(s + 24, 170), h: s + 36, s }; };

/** 저장된 위치가 연결된 모니터 안에 있는지 확인 (모니터를 뺐거나 배율이 바뀐 경우 대비) */
const validPos = (x, y, w, h) => screen.getAllDisplays().some(d => {
  const a = d.workArea; const cx = x + w / 2, cy = y + h / 2;
  return cx >= a.x && cx <= a.x + a.width && cy >= a.y && cy <= a.y + a.height;
});
const defaultPos = (w, h) => { const a = screen.getPrimaryDisplay().workArea; return { x: a.x + a.width - w - 24, y: a.y + a.height - h - 16 }; };
const ensureOnScreen = () => {
  if (!pet) return; const [x, y] = pet.getPosition(); const [w, h] = pet.getSize();
  if (!validPos(x, y, w, h)) { const p = defaultPos(w, h); pet.setPosition(p.x, p.y); cfg.x = p.x; cfg.y = p.y; saveCfg(); }
};

const createMain = () => {
  main = new BrowserWindow({
    width: 1280, height: 840, minWidth: 380, minHeight: 600, show: false, title: 'DOZY', backgroundColor: '#FBF6EF',
    icon: path.join(DIST, 'assets/brand/icon-cream.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), backgroundThrottling: false, contextIsolation: true },
  });
  main.loadFile(path.join(DIST, 'index.html'));
  const hidden = process.argv.includes('--hidden') || (isMac && app.getLoginItemSettings().wasOpenedAtLogin);
  main.once('ready-to-show', () => { if (!hidden) main.show(); });
  // 메인 창 닫기 = 숨기기 (캐릭터와 타이머는 계속)
  main.on('close', e => { if (!quitting) { e.preventDefault(); main.hide(); } });
  main.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  main.webContents.on('will-navigate', (e, url) => { if (/^https?:/.test(url)) { e.preventDefault(); shell.openExternal(url); } });
};

const createPet = () => {
  const { w, h, s } = petBox();
  let x = cfg.x, y = cfg.y;
  if (x === null || y === null || !validPos(x, y, w, h)) ({ x, y } = defaultPos(w, h));
  pet = new BrowserWindow({
    width: w, height: h, x, y, frame: false, transparent: true, resizable: false, hasShadow: false, skipTaskbar: true,
    focusable: false, fullscreenable: false, minimizable: false, maximizable: false, show: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), backgroundThrottling: false, contextIsolation: true },
  });
  applyPetFlags();
  pet.loadFile(path.join(DIST, 'pet.html'));
  pet.once('ready-to-show', () => { if (cfg.petVisible) pet.showInactive(); });
  pet.webContents.on('did-finish-load', () => pet.webContents.send('pet-settings', { size: s }));
};
const applyPetFlags = () => {
  if (!pet) return;
  pet.setAlwaysOnTop(cfg.alwaysOnTop, 'floating');
  if (isMac) pet.setVisibleOnAllWorkspaces(cfg.alwaysOnTop, { visibleOnFullScreen: true });
  pet.setOpacity(cfg.opacity);
  pet.setIgnoreMouseEvents(cfg.clickThrough, { forward: true });
};
const resizePet = () => {
  if (!pet) return; const { w, h, s } = petBox(); const [x, y] = pet.getPosition(); const [ow, oh] = pet.getSize();
  // 아래쪽 가운데를 기준으로 크기 변경
  pet.setBounds({ x: Math.round(x + ow / 2 - w / 2), y: y + oh - h, width: w, height: h });
  pet.webContents.send('pet-settings', { size: s }); ensureOnScreen();
};
const setPetVisible = v => { cfg.petVisible = v; cfg.petAsked = true; saveCfg(); if (pet) { v ? pet.showInactive() : pet.hide(); } buildTray(); if (main) main.webContents.send('pet-state', { visible: cfg.petVisible, asked: true }); };
const showMain = taskId => { if (!main) return; main.show(); main.focus(); if (taskId) main.webContents.send('open-task', taskId); };

const trayIcon = () => {
  const img = nativeImage.createFromPath(path.join(DIST, 'assets/brand/icon-cream-64.png'));
  return img.resize({ width: isMac ? 18 : 16, height: isMac ? 18 : 16 });
};
const buildTray = () => {
  if (!tray) { tray = new Tray(trayIcon()); tray.setToolTip('DOZY'); tray.on('click', () => { if (!isMac) showMain(); }); }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'DOZY 열기', click: () => showMain() },
    { type: 'separator' },
    { label: '바탕화면 캐릭터 보이기', type: 'checkbox', checked: cfg.petVisible, click: m => setPetVisible(m.checked) },
    { label: '항상 위에 표시', type: 'checkbox', checked: cfg.alwaysOnTop, click: m => { cfg.alwaysOnTop = m.checked; saveCfg(); applyPetFlags(); } },
    { label: '클릭 통과 (캐릭터를 눌러도 뒤 프로그램이 눌림)', type: 'checkbox', checked: cfg.clickThrough, click: m => { cfg.clickThrough = m.checked; saveCfg(); applyPetFlags(); } },
    { label: '캐릭터 위치 초기화', click: () => { if (!pet) return; const [w, h] = pet.getSize(); const p = defaultPos(w, h); pet.setPosition(p.x, p.y); cfg.x = p.x; cfg.y = p.y; saveCfg(); } },
    { label: '컴퓨터 켤 때 자동 실행', type: 'checkbox', checked: cfg.openAtLogin, click: m => {
      cfg.openAtLogin = m.checked; saveCfg();
      app.setLoginItemSettings({ openAtLogin: m.checked, openAsHidden: true, args: ['--hidden'] });
    } },
    { type: 'separator' },
    { label: 'DOZY 완전히 종료', click: () => { quitting = true; app.quit(); } },
  ]));
};

/* ---------- 렌더러와 주고받기 ---------- */
ipcMain.on('pet-drag', (_e, dx, dy) => { if (!pet) return; const [x, y] = pet.getPosition(); pet.setPosition(Math.round(x + dx), Math.round(y + dy)); });
ipcMain.on('pet-drag-end', () => { if (!pet) return; ensureOnScreen(); const [x, y] = pet.getPosition(); cfg.x = x; cfg.y = y; saveCfg(); });
ipcMain.on('pet-ready', () => { if (pet) pet.webContents.send('pet-settings', { size: petBox().s }); });
ipcMain.on('open-main', (_e, taskId) => showMain(taskId));
ipcMain.handle('app-version', () => app.getVersion());
ipcMain.handle('pet-get', () => ({ visible: cfg.petVisible, asked: cfg.petAsked }));
ipcMain.on('pet-set-visible', (_e, v) => setPetVisible(!!v));
ipcMain.on('notify', (_e, { title, body }) => {
  if (Notification.isSupported()) new Notification({ title, body, icon: path.join(DIST, 'assets/brand/icon-cream-180.png'), silent: false }).show();
});
const send = c => pet && pet.webContents.send('pet-command', c);
/** 캐릭터 메뉴에서 바로 종료. 타이머가 돌고 있으면 기록할지 물어봄 (기본: 기록 없이 종료) */
const quitFromPet = async running => {
  if (running) {
    const r = await dialog.showMessageBox({ type: 'question', buttons: ['기록 없이 종료', '기록하고 종료', '취소'], defaultId: 0, cancelId: 2,
      message: '타이머가 아직 돌고 있어요', detail: '기록 없이 종료하면 이번 타이머 시간은 저장되지 않아요.' });
    if (r.response === 2) return;
    send({ type: r.response === 0 ? 'discard' : 'stop' });
    await new Promise(res => setTimeout(res, 500));
  }
  quitting = true; app.quit();
};
ipcMain.on('pet-menu', (_e, s) => {
  if (!pet) return;
  const status = s.running
    ? `${s.kind === 'break' ? '휴식' : '집중'} ${s.paused ? '일시정지' : '중'} · ${s.timerText}${s.taskTitle ? ' · ' + s.taskTitle : ''}`
    : `${s.charName}가 기다리는 중`;
  const taskItems = s.tasks.length ? s.tasks.map(t => ({ label: t.title, click: () => send({ type: s.running ? 'switch' : 'start', taskId: t.id }) })) : [{ label: '진행 중인 과제가 없어요', enabled: false }];
  const tpl = [
    { label: status, enabled: false },
    ...(s.subName ? [{ label: `세부 작업: ${s.subName}`, enabled: false }] : []),
    { type: 'separator' },
    ...(!s.running ? [
      { label: `집중 시작 (${s.focusMin}분, 1순위 과제)`, click: () => send({ type: 'start' }) },
      { label: '과제 골라서 집중 시작', submenu: taskItems },
    ] : [
      s.paused ? { label: '재개', click: () => send({ type: 'resume' }) } : { label: '일시정지', click: () => send({ type: 'pause' }) },
      { label: '작업 종료하고 기록', click: () => send({ type: 'stop' }) },
      ...(s.kind === 'focus' ? [{ label: '과제 변경', submenu: taskItems }] : []),
    ]),
    { label: '체크리스트 확인', enabled: !!s.taskId, click: () => showMain(s.taskId) },
    { label: 'AI 작업 바로가기', enabled: !!s.taskId, click: () => { if (!main) return; main.show(); main.focus(); main.webContents.send('open-ai', s.taskId); } },
    { type: 'separator' },
    { label: '메인 앱 열기', click: () => showMain() },
    { label: '크기', submenu: [['s', '작게'], ['m', '보통'], ['l', '크게']].map(([k, l]) => ({ label: l, type: 'radio', checked: cfg.size === k, click: () => { cfg.size = k; saveCfg(); resizePet(); } })) },
    { label: '투명도', submenu: [[1, '100%'], [0.8, '80%'], [0.6, '60%'], [0.4, '40%']].map(([v, l]) => ({ label: l, type: 'radio', checked: cfg.opacity === v, click: () => { cfg.opacity = v; saveCfg(); applyPetFlags(); } })) },
    { label: '움직임 최소화', type: 'checkbox', checked: s.reduceMotion, click: m => send({ type: 'reduce', value: m.checked }) },
    { label: '항상 위에 표시', type: 'checkbox', checked: cfg.alwaysOnTop, click: m => { cfg.alwaysOnTop = m.checked; saveCfg(); applyPetFlags(); buildTray(); } },
    { label: '클릭 통과 켜기 (끄기는 메뉴바/트레이에서)', click: () => { cfg.clickThrough = true; saveCfg(); applyPetFlags(); buildTray(); } },
    { label: '캐릭터 숨기기', click: () => setPetVisible(false) },
    { type: 'separator' },
    { label: 'DOZY 종료', click: () => quitFromPet(s.running) },
  ];
  Menu.buildFromTemplate(tpl).popup({ window: pet });
});

/* ---------- 시작 ---------- */
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => showMain());
  app.whenReady().then(() => {
    loadCfg();
    if (isMac) app.dock.setIcon(path.join(DIST, 'assets/brand/icon-cream.png'));
    createMain(); createPet(); buildTray();
    screen.on('display-removed', ensureOnScreen);
    screen.on('display-metrics-changed', ensureOnScreen);
    // 절전 후 깨어나면 화면을 다시 그림 (타이머는 시작 시각 기준이라 시간은 그대로 맞음)
    powerMonitor.on('resume', () => { [main, pet].forEach(w => w && w.webContents.send('pet-settings', { size: petBox().s })); ensureOnScreen(); });
    app.on('activate', () => showMain());
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => { /* 트레이에 남아 있음 */ });
}
