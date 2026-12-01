import React, { useMemo, useState } from 'react';
import { LuCopy, LuExternalLink, LuPlus, LuTrash2, LuLink, LuCheck } from 'react-icons/lu';
import type { AiService, Data, Task } from './types';
import { ddayLabel, fmtDue, fmtH, isLocked, progress, remainingMin, uid, unitsDone, unitsTotal } from './logic';
import { update, useData } from './store';
import { ask, Modal, toast } from './ui';

export const BASE_AI: AiService[] = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/new' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app' },
];
const REQUESTS = [
  ['plan', '남은 작업 계획 세우기', '마감까지 남은 작업을 하루 단위로 나눈 현실적인 계획을 세워 줘. 선행 작업 순서를 지켜 줘.'],
  ['feedback', '피드백 반영 방법', '교수님 피드백을 어떻게 반영하면 좋을지 구체적인 수정 방향을 3가지 제안해 줘.'],
  ['idea', '아이디어 확장', '현재 과제 방향을 바탕으로 디자인 아이디어를 확장하거나 개선할 수 있는 방향을 제안해 줘.'],
  ['script', '발표 대본 다듬기', '발표 대본 구성을 잡아 줘. 발표 시간에 맞게 슬라이드별 핵심 문장을 정리해 줘.'],
  ['check', '제출 전 점검', '요구사항과 제출 조건 기준으로 빠진 것이 없는지 점검할 체크리스트를 만들어 줘.'],
] as const;

export const serviceOf = (url: string) => /chatgpt|openai/.test(url) ? 'ChatGPT' : /claude\.ai/.test(url) ? 'Claude' : /gemini|bard/.test(url) ? 'Gemini' : (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return '링크'; } })();

export const buildPrompt = (d: Data, t: Task, request: string) => {
  const c = d.courses.find(x => x.id === t.courseId);
  const done = t.subtasks.filter(s => s.done >= s.target);
  const left = t.subtasks.filter(s => s.done < s.target);
  const line = (s: Task['subtasks'][number]) => {
    const dep = t.subtasks.find(x => x.id === s.dependsOn);
    return `- ${s.name}: ${s.done}/${s.target}${s.hours ? ` (예상 ${s.hours}시간)` : ''}${dep && isLocked(t, s) ? ` · ${dep.name} 완료 후 시작 가능` : ''}`;
  };
  const parts = [
    `나는 ${c ? `'${c.name}' 수업을 듣는 ` : ''}대학생이야. 아래 과제를 함께 진행해 줘.`,
    `\n## 과제`,
    `- 과제명: ${t.title}`,
    c && `- 과목: ${c.name}${c.professor ? ` (${c.professor} 교수님)` : ''}`,
    t.project && `- 프로젝트: ${t.project}`,
    t.desc && `- 과제 목표: ${t.desc}`,
    `- 마감: ${fmtDue(t.due)} (${ddayLabel(t.due)})`,
    (t.fileFormat || t.sizeLimit || t.fileName) && `- 제출 조건: ${[t.fileFormat && `형식 ${t.fileFormat}`, t.sizeLimit && `용량 ${t.sizeLimit} 이하`, t.fileName && `파일명 ${t.fileName}`].filter(Boolean).join(', ')}`,
    t.requirements && `\n## 교수님 요구사항\n${t.requirements.trim()}`,
    `\n## 현재 진행 상황`,
    `- 전체 진행률 ${Math.round(progress(t) * 100)}%, 산출물 ${unitsDone(t)}/${unitsTotal(t)}개 완료, 남은 작업 약 ${fmtH(remainingMin(t))}`,
    done.length && `\n완료한 작업\n${done.map(line).join('\n')}`,
    left.length && `\n남은 작업\n${left.map(line).join('\n')}`,
    t.feedback && `\n## 최근 피드백\n${t.feedback.trim()}`,
    `\n## 요청`,
    request.trim() || '(여기에 요청을 적어 주세요)',
  ];
  return parts.filter(Boolean).join('\n').trim();
};

export const AIModal = ({ taskId, onClose }: { taskId: string; onClose: () => void }) => {
  const data = useData(); const t = data.tasks.find(x => x.id === taskId);
  const services = [...BASE_AI, ...(data.aiServices ?? [])];
  const [svc, setSvc] = useState(services[0].id);
  const [req, setReq] = useState<string>(REQUESTS[0][2]);
  const [reqKey, setReqKey] = useState<string>(REQUESTS[0][0]);
  const base = useMemo(() => (t ? buildPrompt(data, t, req) : ''), [data, t, req]);
  const [edited, setEdited] = useState<string | null>(null);
  const prompt = edited ?? base;
  const [copied, setCopied] = useState(false);
  const [newUrl, setNewUrl] = useState(''); const [newMemo, setNewMemo] = useState('');
  const [addSvc, setAddSvc] = useState(false); const [sName, setSName] = useState(''); const [sUrl, setSUrl] = useState('');
  if (!t) return null;
  const service = services.find(s => s.id === svc)!;
  const copy = async () => {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 2500); return true; }
    catch { toast('복사가 막혀 있어요. 프롬프트를 길게 눌러 직접 복사해 주세요.'); return false; }
  };
  const links = t.aiLinks ?? [];
  const addLink = () => {
    const u = newUrl.trim(); if (!/^https?:\/\//.test(u)) return toast('https:// 로 시작하는 주소를 넣어 주세요');
    update(d => { const x = d.tasks.find(y => y.id === t.id)!; (x.aiLinks ??= []).unshift({ id: uid(), service: serviceOf(u), url: u, memo: newMemo.trim(), createdAt: Date.now() }); });
    setNewUrl(''); setNewMemo(''); toast('대화 링크를 저장했어요');
  };
  return (
    <Modal title={`AI 작업 · ${t.title}`} onClose={onClose} footer={<>
      <button className="btn" onClick={copy}>{copied ? <><LuCheck />복사됨</> : <><LuCopy />프롬프트 복사</>}</button>
      <span className="grow" />
      <a className="btn primary" href={service.url} target="_blank" rel="noreferrer" onClick={() => { copy(); }}><LuExternalLink />복사하고 {service.name} 열기</a></>}>
      <div className="field"><span>AI 서비스</span>
        <div className="row wrap">{services.map(s => <button key={s.id} className={'chip' + (svc === s.id ? ' on' : '')} onClick={() => setSvc(s.id)}>{s.name}</button>)}
          <button className="chip" onClick={() => setAddSvc(v => !v)}><LuPlus />직접 추가</button></div></div>
      {addSvc && <div className="row wrap" style={{ gap: 6 }}>
        <input type="text" style={{ flex: '1 1 120px' }} placeholder="이름 (예: Perplexity)" value={sName} onChange={e => setSName(e.target.value)} />
        <input type="url" style={{ flex: '2 1 200px' }} placeholder="https://" value={sUrl} onChange={e => setSUrl(e.target.value)} />
        <button className="btn sm primary" onClick={() => { if (!sName.trim() || !/^https?:\/\//.test(sUrl)) return toast('이름과 https:// 주소를 넣어 주세요'); const id = uid(); update(d => { (d.aiServices ??= []).push({ id, name: sName.trim(), url: sUrl.trim(), custom: true }); }); setSvc(id); setAddSvc(false); setSName(''); setSUrl(''); }}>추가</button></div>}
      {service.custom && <button className="btn sm ghost danger" style={{ justifySelf: 'start' }} onClick={async () => { if (await ask(`'${service.name}'를 목록에서 뺄까요?`, '빼기', true)) { update(d => { d.aiServices = (d.aiServices ?? []).filter(x => x.id !== service.id); }); setSvc('chatgpt'); } }}><LuTrash2 />{service.name} 목록에서 빼기</button>}
      <div className="field"><span>무엇을 부탁할까요?</span>
        <div className="row wrap">{REQUESTS.map(([k, l, v]) => <button key={k} className={'chip' + (reqKey === k ? ' on' : '')} onClick={() => { setReqKey(k); setReq(v); setEdited(null); }}>{l}</button>)}
          <button className={'chip' + (reqKey === 'custom' ? ' on' : '')} onClick={() => { setReqKey('custom'); setReq(''); setEdited(null); }}>직접 입력</button></div>
        <textarea style={{ minHeight: 64 }} value={req} placeholder="예) 렌더링 3장의 연출 방향을 제안해 줘" onChange={e => { setReq(e.target.value); setReqKey('custom'); setEdited(null); }} /></div>
      <label className="field"><span>보낼 프롬프트 <span className="hint">(과제 정보로 자동 작성됐어요. 직접 고쳐도 돼요)</span></span>
        <textarea style={{ minHeight: 220, fontSize: 14 }} value={prompt} onChange={e => setEdited(e.target.value)} /></label>
      {edited !== null && <button className="btn sm ghost" style={{ justifySelf: 'start' }} onClick={() => setEdited(null)}>과제 정보로 다시 만들기</button>}
      <p className="small muted" style={{ margin: 0 }}>{service.name}이 열리면 입력창에 붙여넣기(⌘V / Ctrl+V)만 하세요. 다른 서비스에 자동으로 입력하는 공식 방법이 없어서 복사 방식으로 해요.</p>

      <div className="card tint stack" style={{ padding: 14, gap: 8 }}>
        <b>이 과제의 AI 대화</b>
        {links.length === 0 && <span className="small muted">진행하던 ChatGPT·Claude 대화 주소를 저장해 두면 다음에 바로 이어갈 수 있어요.</span>}
        {links.map(l => <div key={l.id} className="row" style={{ gap: 8 }}>
          <span className="chip">{l.service}</span>
          <a className="grow" href={l.url} target="_blank" rel="noreferrer" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.memo || l.url}</a>
          <button className="btn icon sm ghost" aria-label="링크 삭제" onClick={() => update(d => { const x = d.tasks.find(y => y.id === t.id)!; x.aiLinks = (x.aiLinks ?? []).filter(y => y.id !== l.id); })}><LuTrash2 /></button></div>)}
        <div className="row wrap" style={{ gap: 6 }}>
          <input type="url" style={{ flex: '2 1 200px' }} placeholder="대화 주소 붙여넣기 (https://chatgpt.com/c/…)" value={newUrl} onChange={e => setNewUrl(e.target.value)} />
          <input type="text" style={{ flex: '1 1 120px' }} placeholder="메모 (예: 렌더링 피드백)" value={newMemo} onChange={e => setNewMemo(e.target.value)} />
          <button className="btn sm" onClick={addLink}><LuLink />저장</button></div>
      </div>
    </Modal>
  );
};
