import React, { useRef, useState } from 'react';
import { LuCopy, LuUpload, LuRotateCcw, LuTrash2, LuCloudOff, LuArrowRight, LuChevronLeft } from 'react-icons/lu';
import type { Data, Prefs, ThemeId } from './types';
import { STYLE_DESC, STYLE_LABEL, emptyData, defaultPrefs, fmtH } from './logic';
import { getData, hasSample, loadSample, removeSample, replaceAll, storageOk, update, useData, useNow } from './store';
import { ask, Character, charStateOf, toast } from './ui';
import { AccountCard } from './account';
import { PetToggleCard } from './petprompt';
import { BadgeGrid, levelOf, xpOf } from './rewards';
import { askNotify, notifyPermission, notifySupported, show } from './notify';
import { useUI } from './ctx';

export const THEMES: { id: ThemeId; name: string; c: [string, string, string, string] }[] = [
  { id: 'cream', name: 'Cream', c: ['#F7F5F2', '#F2EFEB', '#2E2420', '#E8833A'] },
  { id: 'peach', name: 'Peach', c: ['#FBF6F4', '#F7EEEA', '#D4664E', '#E8833A'] },
  { id: 'lavender', name: 'Lavender', c: ['#F7F6FB', '#EFEDF7', '#6A5BC4', '#E8833A'] },
  { id: 'matcha', name: 'Matcha', c: ['#F5F7F3', '#EDF1E9', '#4F7543', '#E8833A'] },
  { id: 'sky', name: 'Sky', c: ['#F4F7FB', '#ECF1F8', '#2F6BC6', '#E8833A'] },
  { id: 'butter', name: 'Butter', c: ['#FBF9F1', '#F5F1E2', '#B98A16', '#E8833A'] },
  { id: 'night', name: 'Night', c: ['#17161A', '#2A282F', '#E9B884', '#F0A25A'] },
];
const setP = <K extends keyof Prefs>(k: K, v: Prefs[K]) => update(d => { d.prefs[k] = v; });

export const ThemePicker = ({ value, onPick }: { value: ThemeId; onPick: (t: ThemeId) => void }) => (
  <div className="themes">{THEMES.map(t => (
    <button key={t.id} className={'theme-sw' + (value === t.id ? ' on' : '')} onClick={() => onPick(t.id)} aria-pressed={value === t.id}>
      <div className="pv" style={{ background: t.c[0] }}><i style={{ background: t.c[1] }} /><i style={{ background: t.c[2] }} /></div>
      <b>{t.name}</b></button>))}</div>
);

const StyleChoices = ({ p }: { p: Prefs }) => (
  <div className="choices">{(Object.keys(STYLE_LABEL) as (keyof typeof STYLE_LABEL)[]).map(k => (
    <button key={k} className={'choice' + (p.style === k ? ' on' : '')} onClick={() => setP('style', k)}><b>{STYLE_LABEL[k]}</b><span>{STYLE_DESC[k]}</span></button>))}</div>
);
const Seg = <T extends string>({ value, opts, onChange }: { value: T; opts: [T, string][]; onChange: (v: T) => void }) =>
  <div className="seg">{opts.map(([k, l]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}</div>;
const Num = ({ label, value, onChange, min, max, step = 1, unit }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit: string }) =>
  <label className="field"><span>{label} ({unit})</span><input type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={e => { const v = +e.target.value; if (!isNaN(v)) onChange(Math.max(min, Math.min(max, v))); }} /></label>;

const DayPattern = ({ p }: { p: Prefs }) => (
  <div className="stack">
    <div className="f2">
      <label className="field"><span>기상 시간</span><input type="time" value={p.wake} onChange={e => setP('wake', e.target.value || '08:00')} /></label>
      <label className="field"><span>취침 시간</span><input type="time" value={p.bed} onChange={e => setP('bed', e.target.value || '01:00')} /></label>
    </div>
    <div className="f2">
      <Num label="하루 최대 작업 시간" unit="시간" value={p.maxWorkHours} min={1} max={16} step={0.5} onChange={v => setP('maxWorkHours', v)} />
      <Num label="주간 목표" unit="시간" value={p.weeklyGoal} min={1} max={80} onChange={v => setP('weeklyGoal', v)} />
    </div>
    <label className="toggle"><span>주말에도 과제하기</span><input type="checkbox" checked={p.weekendWork} onChange={e => setP('weekendWork', e.target.checked)} /></label>
    <p className="small muted" style={{ margin: 0 }}>기상~취침 사이에서 수업·일정을 빼고, 하루 최대 작업 시간까지만 '작업 가능 시간'으로 계산해요.</p>
  </div>
);

export const PrefsPage = () => {
  const data = useData(); const p = data.prefs; const file = useRef<HTMLInputElement>(null); const ui = useUI();
  const copy = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(getData())); toast('데이터를 클립보드에 복사했어요. 메모 앱 등에 붙여넣어 보관하세요.'); }
    catch { toast('복사가 막혀 있어요. 다른 브라우저에서 시도해 주세요.'); }
  };
  const importFile = async (f: File) => {
    try { const d = JSON.parse(await f.text()) as Data; if (!d || !Array.isArray(d.tasks)) throw 0;
      if (await ask('지금 데이터를 이 파일의 내용으로 바꿀까요?', '바꾸기', true)) { replaceAll({ ...emptyData(), ...d, prefs: { ...defaultPrefs(), ...d.prefs } }); toast('불러왔어요'); } }
    catch { toast('DOZY 데이터 파일이 아니에요'); }
  };
  return (
    <div className="grid dash">
      <AccountCard onLogin={ui.openLogin} />
      <PetToggleCard />
      <section className="card c6 stack"><h2>작업 스타일</h2>
        <label className="field"><span>이름</span><input type="text" value={p.name} onChange={e => setP('name', e.target.value)} placeholder="홈 화면 인사에 쓰여요" /></label>
        <StyleChoices p={p} />
        <div className="field"><span>집중이 잘되는 시간대</span><Seg value={p.focusTime} onChange={v => setP('focusTime', v)} opts={[['morning', '오전'], ['afternoon', '오후'], ['evening', '저녁'], ['night', '밤']]} /></div>
        <div className="field"><span>과제 세분화 정도</span><Seg value={p.split} onChange={v => setP('split', v)} opts={[['low', '크게'], ['mid', '보통'], ['high', '잘게']]} /></div>
        <div className="field"><span>알림 빈도</span><Seg value={p.notify} onChange={v => setP('notify', v)} opts={[['low', '적게'], ['mid', '보통'], ['high', '자주']]} />
          <NotifyRow /></div>
      </section>
      <section className="card c6 stack"><h2>하루 패턴</h2><DayPattern p={p} /></section>
      <section className="card c6 stack"><h2>집중 타이머 기본값</h2>
        <div className="f3"><Num label="집중" unit="분" value={p.focusMin} min={5} max={180} onChange={v => setP('focusMin', v)} />
          <Num label="짧은 휴식" unit="분" value={p.breakMin} min={1} max={60} onChange={v => setP('breakMin', v)} />
          <Num label="긴 휴식" unit="분" value={p.longBreakMin} min={5} max={120} onChange={v => setP('longBreakMin', v)} /></div></section>
      <section className="card c6 stack"><h2>Dozy</h2>
        <label className="field"><span>캐릭터 이름</span><input type="text" value={p.charName} maxLength={12} onChange={e => setP('charName', e.target.value)} /></label>
        <label className="field"><span>집중할 때 기본 모습</span><select value={p.character === 'cozy' ? 'cozy' : 'study'} onChange={e => setP('character', e.target.value as any)}>
          <option value="study">Study Dozy (필기)</option><option value="cozy">Cozy Classic (노트북)</option></select></label>
        <label className="toggle"><span>움직임 최소화<div className="small muted">켜면 캐릭터가 멈춘 그림으로 보여요</div></span><input type="checkbox" checked={p.reduceMotion} onChange={e => setP('reduceMotion', e.target.checked)} /></label></section>
      <section className="card c12 stack"><h2>컬러 테마</h2><ThemePicker value={p.theme} onPick={t => setP('theme', t)} />
        <p className="small muted" style={{ margin: 0 }}>과목 색은 테마와 별개로 유지돼요.</p></section>
      <section className="card c12 stack"><h2>데이터</h2>
        <div className="alert info"><LuCloudOff /><div>{storageOk ? <>모든 변경은 먼저 이 기기에 저장되고, 로그인하면 계정으로도 올라가요. 따로 백업해 두고 싶으면 데이터 복사를 쓰세요.</> : <>이 브라우저에서는 저장이 막혀 있어요. 새로고침하면 사라지니 데이터 복사로 보관하세요.</>}</div></div>
        <div className="row wrap">
          <button className="btn" onClick={copy}><LuCopy />데이터 복사(백업)</button>
          <button className="btn" onClick={() => file.current?.click()}><LuUpload />백업 파일 불러오기</button>
          <input ref={file} type="file" accept="application/json,.json,.txt" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
          {hasSample(data) ? <button className="btn" onClick={async () => { if (await ask('예시 과목·과제·기록을 모두 지울까요? 직접 넣은 데이터는 남아요.', '예시 데이터 삭제', true)) { removeSample(); toast('예시 데이터를 지웠어요'); } }}><LuTrash2 />예시 데이터 삭제</button>
            : <button className="btn" onClick={() => { loadSample(); toast('예시 데이터를 넣었어요'); }}>예시 데이터 넣기</button>}
          <button className="btn danger" onClick={async () => { if (await ask('모든 데이터를 지우고 처음부터 시작할까요? 되돌릴 수 없어요.', '모두 지우기', true)) { replaceAll(emptyData()); } }}><LuRotateCcw />초기화</button>
        </div></section>
    </div>
  );
};

/* =================== 온보딩 =================== */
export const Onboarding = () => {
  const data = useData(); const p = data.prefs; const [step, setStep] = useState(0); const [sample, setSample] = useState(true); const ui = useUI();
  const finish = () => { if (sample && !hasSample(getData())) loadSample(); update(d => { d.prefs.onboarded = true; }); location.hash = sample ? 'home' : 'courses'; if (!sample) toast('과목과 시간표부터 등록해 볼까요?'); };
  return (
    <div className="ob"><div className="box">
      <div className="row between"><img className="logo" src="assets/brand/logo.png" alt="DOZY" />{step > 0 && <div className="steps" style={{ width: 120 }}>{[1, 2, 3].map(i => <i key={i} className={i <= step ? 'on' : ''} />)}</div>}</div>
      {step === 0 && <>
        <h1>작은 노력들이 쌓여<br />나만의 하루를 완성해요</h1>
        <p className="muted" style={{ margin: 0 }}>시간표와 생활 패턴으로 과제를 언제 얼마나 할 수 있는지 계산하고, 오늘 할 일을 정리해 드려요.</p>
        <div className="choices">
          <button className={'choice' + (sample ? ' on' : '')} onClick={() => setSample(true)}><b>예시 데이터로 둘러보기</b><span>산업디자인 과목 5개와 과제 예시가 들어가요. 설정에서 한 번에 지울 수 있어요.</span></button>
          <button className={'choice' + (!sample ? ' on' : '')} onClick={() => setSample(false)}><b>처음부터 시작</b><span>내 과목과 시간표를 바로 등록해요.</span></button>
        </div>
        <button className="btn ghost" style={{ justifySelf: 'start' }} onClick={ui.openLogin}>이미 계정이 있어요 · 로그인</button>
      </>}
      {step === 1 && <>
        <h1>어떻게 과제하는 편이에요?</h1>
        <label className="field"><span>이름</span><input type="text" value={p.name} onChange={e => setP('name', e.target.value)} placeholder="예) 지은" /></label>
        <StyleChoices p={p} />
        <div className="field"><span>집중이 잘되는 시간대</span><Seg value={p.focusTime} onChange={v => setP('focusTime', v)} opts={[['morning', '오전'], ['afternoon', '오후'], ['evening', '저녁'], ['night', '밤']]} /></div>
      </>}
      {step === 2 && <><h1>하루 생활 패턴</h1><DayPattern p={p} /></>}
      {step === 3 && <><h1>앱 분위기를 골라 주세요</h1><ThemePicker value={p.theme} onPick={t => setP('theme', t)} /></>}
      <div className="row between">
        {step > 0 ? <button className="btn ghost" onClick={() => setStep(s => s - 1)}><LuChevronLeft />이전</button> : <span />}
        {step < 3 ? <button className="btn primary" onClick={() => setStep(s => s + 1)}>다음<LuArrowRight /></button> : <button className="btn primary" onClick={finish}>시작하기<LuArrowRight /></button>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>로그인하면 아이폰·맥북·윈도우가 같은 데이터를 써요. 설정에서 언제든 로그인할 수 있어요.</p>
    </div></div>
  );
};

/* =================== 마이룸 =================== */
export const RoomPage = () => {
  const data = useData(); const now = useNow(1000); const ch = charStateOf(data, now, null);
  const { xp, focus, done } = xpOf(data); const L = levelOf(xp);
  return (
    <div className="grid dash">
      <section className="c8"><div className="room"><img className="rm pixel" src="assets/rooms/room-default-sm.png" alt="Dozy의 아이소메트릭 픽셀 작업실" />
        <Character state={ch.state} reduce={data.prefs.reduceMotion} size={96} className="dozy" /></div></section>
      <section className="card c4 stack"><h2>{data.prefs.charName}의 방</h2>
        <p style={{ margin: 0 }}>{ch.say}</p>
        <div className="row" style={{ alignItems: 'baseline', gap: 8 }}><span className="big num">Lv.{L.lv}</span><span className="muted num">{xp.toLocaleString()} XP</span></div>
        <div className="bar thick"><i style={{ width: `${L.ratio * 100}%` }} /></div>
        <div className="small muted num">다음 레벨까지 {L.next - xp} XP · 함께한 집중 {fmtH(focus)} · 완료 과제 {done}개</div>
        <p className="small muted" style={{ margin: 0 }}>쉬거나 과제를 못 끝내도 경험치는 줄지 않아요. 가구 꾸미기는 가구별 그림이 준비되면 추가할게요.</p>
      </section>
      <section className="card c12 stack"><h2>획득한 배지</h2><BadgeGrid d={data} /></section>
    </div>
  );
};

const NotifyRow = () => {
  const [perm, setPerm] = useState(notifyPermission());
  if (!notifySupported()) return <span className="hint">이 브라우저는 알림을 지원하지 않아요. 아이폰은 홈 화면에 추가한 DOZY에서 켤 수 있어요.</span>;
  return <div className="row wrap" style={{ gap: 8 }}>
    {perm === 'granted' ? <span className="hint">알림 켜짐 · 마감 전과 타이머 종료 때 알려요 (앱이 켜져 있을 때)</span>
      : perm === 'denied' ? <span className="hint">알림이 차단되어 있어요. 기기 설정에서 DOZY 알림을 허용해 주세요.</span>
      : <button className="btn sm" onClick={async () => setPerm(await askNotify() as any)}>알림 켜기</button>}
    {perm === 'granted' && <button className="btn sm ghost" onClick={() => show('DOZY 알림 테스트', '이렇게 알려 드려요')}>테스트</button>}
  </div>;
};
