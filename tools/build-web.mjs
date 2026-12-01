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

const app = await bundle('app.tsx');
fs.writeFileSync(path.join(dist, 'index.html'), page('DOZY', app,
  '<div id="root"><p style="padding:40px;font-family:sans-serif;color:#8C7768">DOZY를 불러오는 중…</p></div>', `
<meta name="theme-color" content="#FBF6EF">
<link rel="icon" href="assets/brand/icon-cream-64.png">
<link rel="apple-touch-icon" href="assets/brand/icon-cream-180.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+KR:wght@400;500;600;700&display=swap" rel="stylesheet">`));
const pet = await bundle('pet.tsx');
fs.writeFileSync(path.join(dist, 'pet.html'), page('Dozy', { js: pet.js, css: '' }, '<div id="root"></div>'));
fs.cpSync(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });
console.log('dist/index.html', Math.round(fs.statSync(path.join(dist, 'index.html')).size / 1024), 'KB · dist/pet.html', Math.round(fs.statSync(path.join(dist, 'pet.html')).size / 1024), 'KB');
