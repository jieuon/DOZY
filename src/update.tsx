import React, { useEffect, useState } from 'react';
import { LuDownload } from 'react-icons/lu';
import { desk } from './desktop';

/* 데스크톱 앱: 새 버전이 나오면 알려 줘요 (서명 없는 맥 앱은 자동 설치가 안 돼서 다운로드 안내 방식) */
const newer = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; };
export const UpdateBanner = () => {
  const [v, setV] = useState<{ latest: string; url: string } | null>(null);
  useEffect(() => {
    if (!desk?.version) return;
    const run = async () => {
      try {
        const cur = await desk.version();
        const r = await fetch('https://api.github.com/repos/jieuon/DOZY/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
        if (!r.ok) return; const j = await r.json(); const latest = String(j.tag_name || '').replace(/^v/, '');
        if (latest && newer(latest, cur)) setV({ latest, url: j.html_url });
      } catch { /* 오프라인 */ }
    };
    run(); const t = setInterval(run, 6 * 3600e3); return () => clearInterval(t);
  }, []);
  if (!v) return null;
  return <a className="badge-sync" href={v.url} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)', borderColor: 'var(--accent)', textDecoration: 'none' }}><LuDownload />새 버전 v{v.latest} 받기</a>;
};
