// 웹 앱(index.html)과 바탕화면 캐릭터 창(pet.html)을 dist/ 에 만들어요.
// 사용: npm run build:web
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const nodePaths = process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter) : [];
const esbuild = require(process.env.ESBUILD_PATH || 'esbuild');

const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const bundle = async entry => {
  const r = await esbuild.build({
    entryPoints: [path.join(root, 'src', entry)], bundle: true, minify: true, format: 'iife', jsx: 'automatic',
    target: ['es2020', 'safari15'], define: { 'process.env.NODE_ENV': '"production"' }, write: false, outdir: 'out', nodePaths, logLevel: 'warning',
  });
  const js = r.outputFiles.find(f => f.path.endsWith('.js')).text.replace(/<\/script/g, '<\\/script');
  const css = r.outputFiles.find(f => f.path.endsWith('.css'))?.text ?? '';
  return { js, css };
};
const page = (title, { js, css }, body, extraHead = '') => `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>${extraHead}
<style>${css}</style></head>
<body>${body}<script>${js}</script></body></html>`;

// Pretendard 폰트: CI에서는 npm 패키지에서 복사, 없으면 시스템 폰트 사용
let fontCss = '';
try {
  const src = path.join(root, 'node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2');
  if (fs.existsSync(src)) { fs.mkdirSync(path.join(dist, 'assets/fonts'), { recursive: true }); fs.copyFileSync(src, path.join(dist, 'assets/fonts/PretendardVariable.woff2'));
    fontCss = `@font-face{font-family:'Pretendard Variable';font-weight:45 920;font-style:normal;font-display:swap;src:url(assets/fonts/PretendardVariable.woff2) format('woff2-variations')}`; }
} catch { /* 무시 */ }
const app = await bundle('app.tsx');
app.css = fontCss + app.css;
fs.writeFileSync(path.join(dist, 'index.html'), page('DOZY', app,
  '<div id="root"><p style="padding:40px;font-family:sans-serif;color:#8C7768">DOZY를 불러오는 중…</p></div>', `
<meta name="theme-color" content="#FBF6EF">
<link rel="icon" href="assets/brand/icon-cream-64.png">
<link rel="apple-touch-icon" href="assets/brand/icon-cream-180.png">
<link rel="manifest" href="manifest.webmanifest">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="DOZY">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
`));
const pet = await bundle('pet.tsx');
fs.writeFileSync(path.join(dist, 'pet.html'), page('Dozy', { js: pet.js, css: '' }, '<div id="root"></div>'));
fs.cpSync(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true, force: false });
// PWA: 홈 화면 설치용 정보 + 오프라인에서도 열리게 하는 서비스 워커
fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify({
  name: 'DOZY', short_name: 'DOZY', lang: 'ko', start_url: './', scope: './', display: 'standalone',
  background_color: '#FBF6EF', theme_color: '#FBF6EF',
  icons: [{ src: 'assets/brand/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'assets/brand/icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2));
const version = Date.now().toString(36);
fs.writeFileSync(path.join(dist, 'sw.js'), `const C='dozy-${version}';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.webmanifest'])))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 if(e.request.mode==='navigate'||u.pathname.endsWith('.html')){e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));return}
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{const k=n.clone();caches.open(C).then(c=>c.put(e.request,k));return n})))});
`);
console.log('dist/index.html', Math.round(fs.statSync(path.join(dist, 'index.html')).size / 1024), 'KB · dist/pet.html', Math.round(fs.statSync(path.join(dist, 'pet.html')).size / 1024), 'KB');
