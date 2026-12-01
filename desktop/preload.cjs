// 웹 화면(렌더러)과 Electron 메인 프로세스를 안전하게 이어주는 다리
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dozyDesktop', {
  platform: process.platform,
  openMain: taskId => ipcRenderer.send('open-main', taskId),
  openAI: taskId => ipcRenderer.send('open-ai', taskId),
  onOpenTask: cb => ipcRenderer.on('open-task', (_e, id) => cb(id)),
  onOpenAI: cb => ipcRenderer.on('open-ai', (_e, id) => cb(id)),
  notify: (title, body) => ipcRenderer.send('notify', { title, body }),
  petState: {
    get: () => ipcRenderer.invoke('pet-get'),
    set: visible => ipcRenderer.send('pet-set-visible', visible),
    onChange: cb => ipcRenderer.on('pet-state', (_e, s) => cb(s)),
  },
  version: () => ipcRenderer.invoke('app-version'),
  pet: {
    dragBy: (dx, dy) => ipcRenderer.send('pet-drag', dx, dy),
    dragEnd: () => ipcRenderer.send('pet-drag-end'),
    openMenu: summary => ipcRenderer.send('pet-menu', summary),
    onCommand: cb => ipcRenderer.on('pet-command', (_e, c) => cb(c)),
    onSettings: cb => ipcRenderer.on('pet-settings', (_e, s) => cb(s)),
    ready: () => ipcRenderer.send('pet-ready'),
  },
});
