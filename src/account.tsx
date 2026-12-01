import React, { useState } from 'react';
import { LuCloud, LuCloudOff, LuRefreshCw, LuLogOut, LuUserRound, LuTriangleAlert } from 'react-icons/lu';
import { signIn, signOut, signUp, syncNow, useSync } from './sync';
import { Modal, ask, toast } from './ui';
import { WEB_URL } from './config';

const ago = (t?: number) => { if (!t) return ''; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : `${Math.floor(s / 3600)}시간 전`; };

export const SyncBadge = ({ onLogin }: { onLogin: () => void }) => {
  const s = useSync();
  if (s.status === 'off') return <button className="badge-sync" onClick={onLogin} title="로그인하면 아이폰·맥·윈도우가 같은 데이터를 써요"><LuCloudOff />이 기기에만 저장 · 로그인</button>;
  const label = s.status === 'syncing' ? '동기화 중' : s.status === 'offline' ? '오프라인 · 연결되면 올려요' : s.status === 'error' ? '동기화 오류' : `동기화됨 · ${ago(s.lastSync)}`;
  const Icon = s.status === 'error' ? LuTriangleAlert : s.status === 'offline' ? LuCloudOff : LuCloud;
  return <button className="badge-sync" onClick={() => syncNow()} title={s.error || s.email}><Icon />{label}</button>;
};

export const LoginModal = ({ onClose }: { onClose: () => void }) => {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async (e?: React.FormEvent) => {
    e?.preventDefault(); setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('이메일을 확인해 주세요.');
    if (pw.length < 6) return setErr('비밀번호는 6자 이상이에요.');
    if (mode === 'up' && pw !== pw2) return setErr('비밀번호 확인이 달라요.');
    setBusy(true);
    try { await (mode === 'in' ? signIn(email.trim(), pw) : signUp(email.trim(), pw)); toast(mode === 'in' ? '로그인했어요. 데이터를 맞추는 중이에요' : '가입했어요! 이 기기 데이터를 계정에 올리는 중이에요'); onClose(); }
    catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <Modal narrow title={mode === 'in' ? '로그인' : '회원가입'} onClose={onClose} footer={<>
      <button className="btn ghost" onClick={() => { setMode(m => (m === 'in' ? 'up' : 'in')); setErr(''); }}>{mode === 'in' ? '처음이에요 · 회원가입' : '계정이 있어요 · 로그인'}</button>
      <span className="grow" /><button className="btn primary" disabled={busy} onClick={() => go()}>{busy ? '잠시만요…' : mode === 'in' ? '로그인' : '가입하기'}</button></>}>
      <form className="stack" onSubmit={go}>
        <label className="field"><span>이메일</span><input type="text" inputMode="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="field"><span>비밀번호 (6자 이상)</span><input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={e => setPw(e.target.value)} style={{ width: '100%', minHeight: 44, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface)', fontSize: 16 }} /></label>
        {mode === 'up' && <label className="field"><span>비밀번호 확인</span><input type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} style={{ width: '100%', minHeight: 44, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface)', fontSize: 16 }} /></label>}
        <button type="submit" hidden />
      </form>
      {err && <div className="alert bad" role="alert"><LuTriangleAlert /><div>{err}</div></div>}
      <p className="small muted" style={{ margin: 0 }}>{mode === 'up' ? '가입하면 지금 이 기기에 있는 과목·과제·기록이 계정으로 올라가요. 예시 데이터는 올라가지 않아요.' : '로그인하면 계정의 데이터와 이 기기의 데이터가 합쳐져요.'} 비밀번호 찾기 메일은 아직 보낼 수 없으니 잊지 않게 적어 두세요.</p>
    </Modal>
  );
};

export const AccountCard = ({ onLogin }: { onLogin: () => void }) => {
  const s = useSync();
  if (s.status === 'off') return (
    <section className="card c12 stack"><h2>계정과 동기화</h2>
      <div className="alert info"><LuCloudOff /><div>지금은 <b>이 기기에만</b> 저장돼요. 로그인하면 아이폰·맥북·윈도우가 같은 과제와 기록을 써요.</div></div>
      <div className="row wrap"><button className="btn primary" onClick={onLogin}><LuUserRound />로그인 · 회원가입</button></div>
      <p className="small muted" style={{ margin: 0 }}>아이폰에서는 <a href={WEB_URL} target="_blank" rel="noreferrer">{WEB_URL}</a> 를 Safari로 열고 공유 → 홈 화면에 추가하면 앱처럼 쓸 수 있어요.</p>
    </section>);
  return (
    <section className="card c12 stack"><h2>계정과 동기화</h2>
      <div className="row wrap between"><span className="row"><LuUserRound /><b>{s.email}</b></span>
        <span className="small muted">{s.status === 'syncing' ? '동기화 중…' : s.status === 'offline' ? '오프라인 · 연결되면 자동으로 올려요' : s.status === 'error' ? '동기화 오류' : `마지막 동기화 ${ago(s.lastSync)}`}</span></div>
      {s.error && <div className="alert bad"><LuTriangleAlert /><div>{s.error}</div></div>}
      <div className="row wrap">
        <button className="btn" onClick={() => syncNow()}><LuRefreshCw />지금 동기화</button>
        <button className="btn ghost" onClick={async () => { if (await ask('로그아웃할까요? 이 기기의 데이터는 그대로 남아요.', '로그아웃')) { await signOut(); toast('로그아웃했어요'); } }}><LuLogOut />로그아웃</button>
        {s.error && <button className="btn primary" onClick={onLogin}>다시 로그인</button>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>변경 사항은 몇 초 안에 올라가고, 다른 기기는 15초마다 또는 앱을 다시 열 때 가져와요.</p>
    </section>);
};
