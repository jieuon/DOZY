/** Electron 데스크톱 앱에서만 존재 (preload.cjs가 넣어줌). 웹에서는 undefined */
export interface PetSummary {
  running: boolean; paused: boolean; kind?: 'focus' | 'break'; timerText: string; taskId?: string; taskTitle?: string; subName?: string;
  tasks: { id: string; title: string }[]; focusMin: number; reduceMotion: boolean; charName: string;
}
export type PetCommand =
  | { type: 'start'; taskId?: string } | { type: 'pause' } | { type: 'resume' } | { type: 'stop' }
  | { type: 'switch'; taskId: string } | { type: 'reduce'; value: boolean } | { type: 'discard' };
export interface DozyDesktop {
  platform: string;
  openMain: (taskId?: string) => void;
  onOpenTask: (cb: (taskId: string) => void) => void;
  onOpenAI?: (cb: (taskId: string) => void) => void;
  notify: (title: string, body: string) => void;
  petState: { get: () => Promise<{ visible: boolean; asked: boolean }>; set: (v: boolean) => void; onChange: (cb: (s: { visible: boolean; asked: boolean }) => void) => void };
  version: () => Promise<string>;
  pet: {
    dragBy: (dx: number, dy: number) => void; dragEnd: () => void;
    openMenu: (s: PetSummary) => void;
    onCommand: (cb: (c: PetCommand) => void) => void;
    onSettings: (cb: (s: { size: number }) => void) => void;
    ready: () => void;
  };
}
export const desk: DozyDesktop | undefined = (globalThis as any).dozyDesktop;
