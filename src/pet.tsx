import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { discardTimer, getData, pauseTimer, resumeTimer, startTimer, stopTimer, update, useData, useNow } from './store';
import { Character, charStateOf, timerText } from './ui';
import { desk, type PetCommand } from './desktop';
import { rankTasks, nextSubtask } from './logic';

/* 바탕화면 미니 캐릭터 창 (Electron 투명 창 안에서 실행) */
const css = `
html,body{margin:0;background:transparent;overflow:hidden;user-select:none;-webkit-user-select:none;font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,sans-serif}
.pet{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:2px}
.bub{margin-bottom:2px;padding:4px 9px;border-radius:10px;background:rgba(59,42,34,.88);color:#FBF6EF;font-size:12px;font-weight:700;white-space:nowrap;max-width:96%;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.bub small{font-weight:500;opacity:.8;margin-left:4px}
.hit{cursor:grab;touch-action:none;display:block}
.hit:active{cursor:grabbing}
img{pointer-events:none}.pixel{image-rendering:pixelated}
`;

const Pet = () => {
  const data = useData(); const now = useNow(500);
  const [size, setSize] = useState(128);
  const [flash, setFlash] = useState<'alarm' | 'cheer' | null>(null);
  const prev = useRef(data.timer);
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);

  // 타이머가 끝나면 잠깐 알람/만세
  useEffect(() => {
    const p = prev.current; prev.current = data.timer;
    if (p && !data.timer && p.kind === 'focus') {
      const reached = p.targetMin !== null && now.getTime() - p.startedAt - p.pausedTotal >= p.targetMin * 6e4 - 2000;
      setFlash(reached ? 'alarm' : 'cheer'); const t = setTimeout(() => setFlash(null), 6000); return () => clearTimeout(t);
    }
  }, [data.timer]);

  useEffect(() => {
    desk?.pet.onSettings(s => setSize(s.size));
    desk?.pet.onCommand((c: PetCommand) => {
      const d = getData();
      if (c.type === 'start' && !d.timer) {
        const task = c.taskId ? d.tasks.find(t => t.id === c.taskId) : rankTasks(d)[0]?.task;
        startTimer({ kind: 'focus', targetMin: d.prefs.focusMin, taskId: task?.id, subtaskId: task ? nextSubtask(task)?.id : undefined });
      }
      if (c.type === 'pause') pauseTimer();
      if (c.type === 'resume') resumeTimer();
      if (c.type === 'stop') stopTimer();
      if (c.type === 'discard') discardTimer();
      if (c.type === 'switch') {
        if (d.timer) stopTimer();
        const task = getData().tasks.find(t => t.id === c.taskId);
        startTimer({ kind: 'focus', targetMin: getData().prefs.focusMin, taskId: task?.id, subtaskId: task ? nextSubtask(task)?.id : undefined });
      }
      if (c.type === 'reduce') update(x => { x.prefs.reduceMotion = c.value; });
    });
    desk?.pet.ready();
  }, []);

  const t = data.timer;
  const task = data.tasks.find(x => x.id === t?.taskId);
  const ch = charStateOf(data, now, flash);
  const openMenu = () => {
    const d = getData(); const tt = d.timer; const tk = d.tasks.find(x => x.id === tt?.taskId);
    desk?.pet.openMenu({
      running: !!tt, paused: !!tt?.pausedAt, kind: tt?.kind, timerText: timerText(d, Date.now()), taskId: tk?.id ?? rankTasks(d)[0]?.task.id,
      taskTitle: tk?.title, subName: tk?.subtasks.find(s => s.id === tt?.subtaskId)?.name,
      tasks: rankTasks(d).slice(0, 8).map(r => ({ id: r.task.id, title: r.task.title })), focusMin: d.prefs.focusMin,
      reduceMotion: d.prefs.reduceMotion, charName: d.prefs.charName,
    });
  };
  const down = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture(e.pointerId); drag.current = { x: e.screenX, y: e.screenY, moved: 0 }; };
  const move = (e: React.PointerEvent) => {
    const g = drag.current; if (!g) return;
    const dx = e.screenX - g.x, dy = e.screenY - g.y; if (!dx && !dy) return;
    g.moved += Math.abs(dx) + Math.abs(dy); g.x = e.screenX; g.y = e.screenY;
    if (g.moved > 4) desk?.pet.dragBy(dx, dy);
  };
  const up = () => { const g = drag.current; drag.current = null; if (!g) return; if (g.moved <= 4) openMenu(); else desk?.pet.dragEnd(); };

  return (
    <div className="pet">
      {t && <div className="bub">{t.pausedAt ? '일시정지 ' : ''}{timerText(data, now.getTime())}<small>{t.kind === 'break' ? '휴식' : task?.title ?? '집중'}</small></div>}
      {!t && flash && <div className="bub">{flash === 'alarm' ? '타이머 끝!' : '수고했어요'}</div>}
      <div className="hit" title={`${data.prefs.charName} · 클릭하면 메뉴`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onContextMenu={e => { e.preventDefault(); openMenu(); }}>
        <Character state={ch.state} reduce={data.prefs.reduceMotion} size={size} />
      </div>
    </div>
  );
};

const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
createRoot(document.getElementById('root')!).render(<Pet />);
