import type { ApiQuestion } from "./api-client";

export const modes = {
  adaptive: "Adaptive", practice: "Practice", exam: "Exam", speed: "Speed",
  survival: "Survival", revision: "Revision", mock: "Mock test", duel: "Multiplayer",
};
export type Mode = keyof typeof modes;
export const descriptions: Record<Mode, string> = {
  adaptive: "Mix weak concepts with new questions. Get your score at the end.",
  practice: "Check each answer and see the explanation as you go.",
  exam: "Review and change your answers before submitting the whole set.",
  speed: "Answer as many questions as you can in two minutes.",
  survival: "Check one answer at a time. Your first mistake ends the run.",
  revision: "Retry missed custom questions. A correct retry clears a mistake.",
  mock: "20 questions in 20 minutes. The clock keeps running if you leave.",
  duel: "Invite a friend to a three-minute round. Both players get the same questions. No XP or ranking changes.",
};

export type Feedback = { answer: number; explanation: string };
export type Draft = {
  id: string;
  stream: string;
  topics: string[];
  mode: Mode;
  questions: ApiQuestion[];
  index: number;
  choices: number[];
  flags: number[];
  eliminated: number[][];
  feedback: (Feedback | null)[];
  seconds: number;
  remaining: number[];
  deadline: number;
  savedAt: number;
  activeMs?: number;
  pending?: boolean;
};
export type Saved = Pick<ApiQuestion, "_id" | "question" | "topic" | "options">;
export const storageKey = (uid: string, key: string) => "quizai:v1:" + uid + ":" + key;

export function readLocal<T>(uid: string, key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(storageKey(uid, key)) || "null") ?? fallback;
  } catch { return fallback; }
}
export function saveLocal(uid: string, key: string, value: unknown) {
  try {
    localStorage.setItem(storageKey(uid, key), JSON.stringify(value));
    return true;
  } catch { return false; }
}
export function drafts(uid: string): Draft[] {
  const data = readLocal<Draft[]>(uid, "drafts", []);
  return Array.isArray(data) ? data.filter(item => item?.questions?.length &&
    Date.now() - item.savedAt < 7 * 86400000) : [];
}
export function saveDraft(uid: string, draft: Draft, remove = false) {
  const rest = drafts(uid).filter(item => item.id !== draft.id);
  return saveLocal(uid, "drafts", remove ? rest : [draft, ...rest].slice(0, 5));
}
export function quickLink(topic: string) {
  return "/quiz/play?" + new URLSearchParams({ stream: "General", topics: topic, count: "5", mode: "practice", timer: "0" });
}
