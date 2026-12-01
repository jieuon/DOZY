import { createContext, useContext } from 'react';

export type Page = 'home' | 'calendar' | 'courses' | 'tasks' | 'focus' | 'insights' | 'room' | 'prefs';
export interface UI {
  go: (p: Page) => void;
  openTask: (id: string) => void;
  editTask: (id: string | 'new', preset?: { courseId?: string }) => void;
  startFocus: (taskId?: string, subtaskId?: string) => void;
  openAI: (taskId: string) => void;
  openLogin: () => void;
}
export const UICtx = createContext<UI>(null as any);
export const useUI = () => useContext(UICtx);
