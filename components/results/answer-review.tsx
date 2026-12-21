"use client";

import { useState } from "react";
import { Bookmark, Check, NotebookPen, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { QuestionText } from "@/components/quiz/question-text";
import { saveReviewNote } from "@/lib/api-client";
import { statusOf, difficultyOf, type AttemptReport } from "@/lib/quiz-report";
import { readLocal, saveLocal, type Saved } from "@/lib/study";

const filters = ["All", "Incorrect", "Skipped", "Correct", "Saved"] as const;

export function AnswerReview({ attempt, uid }: { attempt: AttemptReport; uid: string }) {
  const client = useQueryClient();
  const [filter, setFilter] = useState<typeof filters[number]>("All");
  const [saved, setSaved] = useState(() => readLocal<Saved[]>(uid, "bookmarks", []));
  const [notes, setNotes] = useState(() => Object.fromEntries(attempt.answers.map(a => [a.questionId, a.note ?? ""])));
  const [edits, setEdits] = useState<Record<string,string>>({});
  const [saving, setSaving] = useState("");
  const rows = attempt.answers.map((a, index) => ({
    ...a, index, status: statusOf(a), bookmarked: saved.some(s => s._id === a.questionId),
  }));
  const matching = (name: typeof filters[number]) => rows.filter(row =>
    name === "All" || (name === "Saved" ? row.bookmarked : row.status === name));
  const visible = matching(filter);

  function bookmark(row: typeof rows[number]) {
    const q = row.question;
    if (!q) return;
    const items = row.bookmarked ? saved.filter(s => s._id !== row.questionId) :
      [{ _id: row.questionId, question: q.question, topic: q.topic, options: q.options }, ...saved];
    if (saveLocal(uid, "bookmarks", items)) {
      setSaved(items);
      toast.success(row.bookmarked ? "Bookmark removed" : "Saved on this device for revision");
    } else toast.error("Can’t save to this device.");
  }

  function cancel(key: string) {
    setEdits(e => {
      const copy = { ...e };
      delete copy[key];
      return copy;
    });
  }
  async function save(key: string) {
    setSaving(key);
    try {
      const result = await saveReviewNote(attempt._id, key, edits[key]);
      setNotes(n => ({ ...n, [key]: result.note }));
      cancel(key);
      client.setQueriesData<AttemptReport>({ queryKey: ["attempt", uid] }, previous =>
        previous?._id === attempt._id ? { ...previous, answers: previous.answers.map(a =>
          a.questionId === key ? { ...a, note: result.note } : a) } : previous);
      toast.success(result.note ? "Note saved" : "Note removed");
    } catch { toast.error("Couldn’t save your note. Your draft is still here."); }
    finally { setSaving(""); }
  }
  return <section id="review" className="report-review">
    <div className="report-line">
      <h2>Answer review</h2>
      <span aria-live="polite" className="report-muted">{visible.length} of {rows.length} questions</span>
    </div>
    <div className="filters" role="group" aria-label="Filter answers">
      {filters.map(name => <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
        {name} <span>{matching(name).length}</span>
      </button>)}
    </div>
    {!visible.length && <div className="report-box">
      <p>{filter === "Saved" ? "Bookmark a question to keep it here and on your dashboard." : "No answers in this group."}</p>
      {filter !== "All" && <button className="study-link" onClick={() => setFilter("All")}>Show all answers</button>}
    </div>}
    {visible.map(row => {
      const { question: q, questionId: id, status } = row;
      return <article className="report-box answer-card" key={id} data-status={status}>
        <div className="report-line">
          <div className="report-inline"><span className="report-label">Q{String(row.index+1).padStart(2, "0")}</span>
            <strong className="status-tag">{status}</strong>
            {q && <small>{q.concept || q.topic} {q.difficulty ? "· " + difficultyOf(q) : ""}</small>}
          </div>
          {q && <button className="bookmark" onClick={() => bookmark(row)} aria-pressed={row.bookmarked} aria-label={"Bookmark question " + (row.index+1)} title="Save for revision">
            <Bookmark size={18} fill={row.bookmarked ? "currentColor" : "none"}/>
          </button>}
        </div>
        {q ? <>
          <h3><QuestionText text={q.question}/></h3>
          <ol className="review-options">
            {q.options.map((text,i) => {
              const picked = i === row.selectedOption;
              const right = i === q.answer;
              return <li key={i} data-mark={right ? "right" : picked ? "wrong" : ""}>
                <b>{String.fromCharCode(65+i)}</b><div><QuestionText text={text}/></div>
                {(picked || right) && <small>{right ? <Check size={15}/> : <X size={15}/>}{picked ? right ? "Your answer · correct" : "Your answer" : "Correct answer"}</small>}
              </li>;
            })}
          </ol>
          <div className="explanation">
            <strong>Explanation</strong>
            {q.explanation ? <p><QuestionText text={q.explanation}/></p> : <p>No explanation was recorded for this question.</p>}
          </div>
        </> : <p className="report-muted">The original question is no longer available.</p>}
        {!attempt.replay && (edits[id] !== undefined ? <form className="private-note" onSubmit={e => { e.preventDefault(); void save(id); }}>
          <label htmlFor={"note-"+id}>Private note</label>
          <textarea id={"note-"+id} autoFocus rows={3} value={edits[id]} disabled={saving === id} maxLength={2000} placeholder="What will help you remember this?" onChange={e => setEdits({ ...edits, [id]: e.target.value })}/>
          <div className="report-inline">
            <button type="submit" className="study-button" disabled={!!saving || (!notes[id] && !edits[id].trim())}>
              {saving === id ? "Saving…" : notes[id] && !edits[id].trim() ? "Remove note" : "Save note"}
            </button>
            <button type="button" disabled={saving === id} onClick={() => cancel(id)}>Cancel</button>
          </div>
        </form> : <div className="private-note">
          {notes[id] && <p>{notes[id]}</p>}
          <button className="study-link" onClick={() => setEdits({ ...edits, [id]: notes[id] || "" })}>
            <NotebookPen size={16}/>{notes[id] ? "Edit private note" : "Add private note"}
          </button>
        </div>)}
      </article>;
    })}
  </section>;
}
