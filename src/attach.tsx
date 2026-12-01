import React, { useEffect, useRef, useState } from 'react';
import { LuPaperclip, LuTrash2, LuFileText, LuDownload } from 'react-icons/lu';
import type { Attachment, Task } from './types';
import { uid } from './logic';
import { update } from './store';
import { currentUserId, deleteFile, signedUrl, uploadFile, useSync } from './sync';
import { ask, toast } from './ui';

const MAX = 10 * 1024 * 1024;
/** 큰 이미지는 1600px JPEG로 줄여서 올려요 (무료 저장 공간 아끼기) */
const shrink = (f: File) => new Promise<Blob>(res => {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return res(f);
  const img = new Image(); const url = URL.createObjectURL(f);
  img.onload = () => {
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    if (k === 1 && f.size < 1.5e6) { URL.revokeObjectURL(url); return res(f); }
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    c.toBlob(b => res(b || f), 'image/jpeg', 0.85);
  };
  img.onerror = () => { URL.revokeObjectURL(url); res(f); }; img.src = url;
});
const kb = (n: number) => n > 1e6 ? `${(n / 1e6).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1e3))}KB`;

const Thumb = ({ a }: { a: Attachment }) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => { signedUrl(a.path).then(setUrl).catch(() => setUrl(undefined)); }, [a.path]);
  const isImg = a.type.startsWith('image/');
  return (
    <a className="att" href={url} target="_blank" rel="noreferrer" aria-label={`${a.name} 열기`}>
      {isImg && url ? <img src={url} alt={a.name} /> : <span className="att-ic">{isImg ? '' : <LuFileText />}</span>}
      <span className="att-n">{a.name}</span>
    </a>
  );
};

export const Attachments = ({ t }: { t: Task }) => {
  const s = useSync(); const ref = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false);
  const list = t.attachments ?? [];
  const add = async (files: FileList) => {
    const uidU = currentUserId(); if (!uidU) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const blob = await shrink(f);
        if (blob.size > MAX) { toast(`${f.name}: 10MB를 넘어서 올릴 수 없어요`); continue; }
        const id = uid(); const name = blob === f ? f.name : f.name.replace(/\.\w+$/, '') + '.jpg';
        const path = `${uidU}/${t.id}/${id}-${name.replace(/[^\w.가-힣-]+/g, '_')}`;
        await uploadFile(path, blob);
        update(d => { const x = d.tasks.find(y => y.id === t.id); if (x) (x.attachments ??= []).push({ id, path, name, type: blob.type || f.type, size: blob.size, createdAt: Date.now() }); });
      }
      toast('첨부했어요');
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  const remove = async (a: Attachment) => {
    if (!(await ask(`'${a.name}'를 삭제할까요?`, '삭제', true))) return;
    try { await deleteFile(a.path); } catch { /* 이미 없으면 무시 */ }
    update(d => { const x = d.tasks.find(y => y.id === t.id); if (x) x.attachments = (x.attachments ?? []).filter(y => y.id !== a.id); });
  };
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <div className="row between"><b>참고 자료 · 작업 이미지</b>
        {s.status !== 'off' && <button className="btn sm" disabled={busy} onClick={() => ref.current?.click()}><LuPaperclip />{busy ? '올리는 중…' : '첨부'}</button>}</div>
      <input ref={ref} type="file" multiple hidden accept="image/*,application/pdf,.ppt,.pptx,.key,.ai,.psd,.fig,.zip,.doc,.docx,.hwp,.txt" onChange={e => { if (e.target.files?.length) add(e.target.files); e.target.value = ''; }} />
      {s.status === 'off' ? <span className="small muted">로그인하면 이미지와 파일을 첨부하고 다른 기기에서도 볼 수 있어요.</span>
        : list.length ? <div className="atts">{list.map(a => <div key={a.id} className="att-w"><Thumb a={a} />
          <div className="row small muted" style={{ gap: 4 }}><span className="num">{kb(a.size)}</span><span className="grow" />
            <button className="btn icon sm ghost" aria-label={`${a.name} 삭제`} onClick={() => remove(a)}><LuTrash2 /></button></div></div>)}</div>
        : <span className="small muted">레퍼런스, 스케치 사진, 교수님 자료를 올려 두세요. 파일 하나 10MB까지, 큰 사진은 자동으로 줄여요.</span>}
    </div>
  );
};
export { LuDownload };
