export type ThemeId = 'cream' | 'peach' | 'lavender' | 'matcha' | 'sky' | 'butter' | 'night';
export type WorkStyle = 'spread' | 'deep' | 'deadline' | 'mixed';
export type EventType = 'work' | 'appointment' | 'commute' | 'meal' | 'rest' | 'personal' | 'etc';

export interface Slot { day: number; start: string; end: string } // day: 0=월 ~ 6=일

export interface Course {
  id: string; name: string; professor: string; room: string; color: string; memo: string;
  slots: Slot[]; character?: CharacterStyle; sample?: boolean;
}

export interface PersonalEvent {
  id: string; title: string; type: EventType; repeat: 'weekly' | 'once';
  days: number[]; date?: string; start: string; end: string; blocksWork: boolean; sample?: boolean;
}

export interface Subtask { id: string; name: string; target: number; done: number; hours?: number; dependsOn?: string }

export interface Task {
  id: string; title: string; courseId?: string; project: string; desc: string; requirements: string;
  due: string; // YYYY-MM-DDTHH:mm (local)
  importance: 1 | 2 | 3; difficulty: 1 | 2 | 3; estimate: number; // hours
  status: 'todo' | 'doing' | 'done'; weighted: boolean;
  submitLink: string; fileName: string; fileFormat: string; sizeLimit: string; feedback: string;
  subtasks: Subtask[]; createdAt: number; completedAt?: number; sample?: boolean; aiLinks?: AiLink[];
}

export interface AiLink { id: string; service: string; url: string; memo: string; createdAt: number }
export interface AiService { id: string; name: string; url: string; custom?: boolean }

export interface Session {
  id: string; kind: 'focus' | 'break'; taskId?: string; subtaskId?: string; courseId?: string;
  start: number; minutes: number; manual?: boolean; sample?: boolean;
}

export interface UnitLog { id?: string; t: number; taskId: string; delta: number; sample?: boolean }

export interface Timer {
  kind: 'focus' | 'break'; targetMin: number | null; // null = 자유 타이머
  taskId?: string; subtaskId?: string; startedAt: number; pausedAt: number | null; pausedTotal: number;
}

export type CharacterStyle = 'auto' | 'cozy' | 'study';

export interface Prefs {
  name: string; style: WorkStyle; focusTime: 'morning' | 'afternoon' | 'evening' | 'night';
  wake: string; bed: string; maxWorkHours: number; weekendWork: boolean;
  focusMin: number; breakMin: number; longBreakMin: number; split: 'low' | 'mid' | 'high'; notify: 'low' | 'mid' | 'high';
  weeklyGoal: number; theme: ThemeId; reduceMotion: boolean; charName: string; character: CharacterStyle; onboarded: boolean;
}

export interface Data {
  v: 1; prefs: Prefs; courses: Course[]; events: PersonalEvent[]; tasks: Task[];
  sessions: Session[]; units: UnitLog[]; timer: Timer | null; lastDone?: number;
  templates: Template[]; aiServices?: AiService[];
}

export interface Template { id: string; name: string; subtasks: { name: string; target: number; hours?: number; dep?: number }[]; custom?: boolean }
