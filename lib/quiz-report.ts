export interface ReviewQuestion {
  question: string;
  options: string[];
  answer: number;
  concept?: string;
  topic?: string;
  explanation?: string;
  stream?: string;
  difficulty?: number;
}

export interface ReviewAnswer {
  questionId: string;
  isCorrect: boolean;
  selectedOption: number;
  note?: string;
  question: ReviewQuestion | null;
}

export interface AttemptReport {
  _id: string;
  stream: string;
  topics: string[];
  createdAt: string;
  mode?: string;
  score: number;
  totalQuestions: number;
  activeMs?: number;
  answers: ReviewAnswer[];
  previous?: { score: number; createdAt: string } | null;
  badges?: string[];
  receipt?: {
    xpAwarded: number;
    newLevel: number;
    levelChange: number;
    totalXp?: number;
    streak?: number;
    bestStreak?: number;
  };
  replay?: boolean;
}

export const statusOf = (a: ReviewAnswer) =>
  a.selectedOption == null || a.selectedOption < 0 ? "Skipped" : a.isCorrect ? "Correct" : "Incorrect";

export function difficultyOf(q: ReviewQuestion | null) {
  if (!q?.difficulty) return "Not recorded";
  return q.difficulty < 3 ? "Easy" : q.difficulty === 3 ? "Medium" : "Hard";
}

export function formatDuration(ms?: number) {
  if (ms == null) return "Not recorded";
  const seconds = Math.round(ms / 1000);
  if (seconds < 1) return "<1s";
  const minutes = Math.floor(seconds / 60);
  return [minutes >= 60 && Math.floor(minutes / 60) + "h", minutes > 0 && minutes % 60 + "m", seconds % 60 + "s"].filter(Boolean).join(" ");
}

export function breakdown(answers: ReviewAnswer[], key: (q: ReviewQuestion | null) => string) {
  const groups = new Map<string, { name: string; correct: number; count: number }>();
  for (const item of answers) {
    const name = key(item.question);
    const group = groups.get(name) ?? { name, correct: 0, count: 0 };
    group.count++;
    if (statusOf(item) === "Correct") group.correct++;
    groups.set(name, group);
  }
  return [...groups.values()].map(g => ({ ...g, percent: Math.round(g.correct * 100 / g.count) }));
}

export function summarize(report: AttemptReport) {
  const { answers, stream, topics, score, previous, activeMs, totalQuestions } = report;
  const daily = stream === "Daily Quest";
  const label = daily ? "Daily " + (topics[0] || "Quest").replaceAll("_", " ").replace(/\b\w/g, s => s.toUpperCase()) : stream;
  const correct = answers.filter(a => statusOf(a) === "Correct").length;
  const skipped = answers.filter(a => statusOf(a) === "Skipped").length;
  const incorrect = answers.length - correct - skipped;
  const byTopic = breakdown(answers, q => q?.topic || q?.concept || "Not recorded")
    .sort((a,b) => a.percent - b.percent);
  const levels = ["Easy","Medium","Hard","Not recorded"];
  const byLevel = breakdown(answers, difficultyOf).sort((a,b) => levels.indexOf(a.name) - levels.indexOf(b.name));
  const missed = answers.filter(a => statusOf(a) !== "Correct");
  const focus = [...new Set(missed.map(a => a.question?.concept || a.question?.topic)
    .filter((v): v is string => !!v?.trim()))].slice(0,5);
  const subject = answers.find(a => a.question?.stream)?.question?.stream || (daily && topics[0] === "tech" ? "Technology" : "General");
  const recommended = focus.length ? focus : topics.filter(Boolean).map(t => t.replaceAll("_", " ")).slice(0,5);
  const params = new URLSearchParams({
    topics: recommended.map(s => s.replaceAll(",", " ").slice(0,100)).join(","),
    stream: subject, mode: "practice", count: "5", timer: "0",
    difficulty: score === 100 ? "hard" : "medium", source: report._id,
  });
  return {
    label, correct, skipped, incorrect, byTopic, byLevel, focus,
    delta: previous ? score - previous.score : null,
    next: recommended.length && report._id ? "/quiz/play?" + params : "/quiz/stream",
    time: formatDuration(activeMs),
    average: formatDuration(activeMs != null && totalQuestions ? activeMs / totalQuestions : undefined),
    date: new Date(report.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
  };
}
export type Summary = ReturnType<typeof summarize>;

export function newQuestions<T extends { _id: string; question: string }>(questions: T[], original: ReviewAnswer[]) {
  const normalize = (s: string) => s.toLowerCase().replace(/[\s?.!]+/g, " ").trim();
  const ids = new Set(original.map(a => a.questionId));
  const seen = new Set(original.map(a => normalize(a.question?.question || "")));
  return questions.filter(q => {
    const text = normalize(q.question);
    if (!text || ids.has(q._id) || seen.has(text)) return false;
    seen.add(text);
    return true;
  });
}
