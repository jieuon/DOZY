import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { desk } from './desktop';
import { Modal } from './ui';
import { getData } from './store';

/* 데스크톱 앱 전용: 바탕화면 캐릭터 표시 여부 */
let st: { visible: boolean; asked: boolean } | null = null; const ls = new Set<() => void>();
const emit = (s: typeof st) => { st = s; ls.forEach(f => f()); };
if (desk?.petState) { desk.petState.get().then(emit); desk.petState.onChange(emit); }
export const usePetState = () => useSyncExternalStore(cb => { ls.add(cb); return () => { ls.delete(cb); }; }, () => st);
export const setPetVisible = (v: boolean) => desk?.petState.set(v);

export const PetPrompt = () => {
  const s = usePetState(); const [later, setLater] = useState(false);
  if (!desk || !s || s.asked || later) return null;
  const reduce = getData().prefs.reduceMotion;
  return (
    <Modal narrow title="바탕화면에 Dozy를 띄울까요?" onClose={() => setLater(true)} footer={<>
      <button className="btn" onClick={() => setPetVisible(false)}>띄우지 않기</button>
      <button className="btn primary" onClick={() => setPetVisible(true)}>띄우기</button></>}>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
        <img className="pixel" src={reduce ? 'assets/characters/still-cozy-idle.png' : 'assets/animations/cozy-idle.gif'} alt="" style={{ width: 112, height: 112 }} />
      </div>
      <p style={{ margin: 0 }}>Figma나 Fusion 360 같은 다른 프로그램 위에 작은 Dozy가 떠 있어요. 누르면 집중 타이머를 바로 켤 수 있어요.</p>
      <p className="small muted" style={{ margin: 0 }}>나중에 설정이나 메뉴바(트레이) 아이콘에서 언제든 켜고 끌 수 있어요.</p>
    </Modal>
  );
};

export const PetToggleCard = () => {
  const s = usePetState();
  if (!desk || !s) return null;
  return (
    <section className="card c12 stack"><h2>바탕화면 캐릭터</h2>
      <label className="toggle"><span>바탕화면에 Dozy 띄우기<div className="small muted">메인 창을 닫아도 다른 프로그램 위에 떠 있어요</div></span>
        <input type="checkbox" checked={s.visible} onChange={e => setPetVisible(e.target.checked)} /></label>
    </section>
  );
};
export { useEffect };
