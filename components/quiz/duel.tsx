"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { request, type ApiQuestion } from "@/lib/api-client";
import { type Draft } from "@/lib/study";
import { StudyPlayer } from "./study-player";
import { newSession } from "@/hooks/use-adaptive-quiz";

interface Round {
  start: number; end: number; now: number; total: number;
  opponent: number | null; score: number | null;
  questions: ApiQuestion[];
}

function send(code: string, action: string, choices?: number[]) {
  return request<Round>("/study/rooms/" + encodeURIComponent(code), {
    method: "POST", body: JSON.stringify({ action, choices }),
  });
}

export function Duel({ uid, code, host }: { uid: string; code: string; host: boolean }) {
  const [joined, setJoined] = useState(host);
  const [draft, setDraft] = useState<Draft>();
  const [sent, setSent] = useState<Round>();
  const [failure, setFailure] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["round", code, uid],
    queryFn: () => send(code, host ? "status" : "join"),
    enabled: joined,
    refetchInterval: query => {
      const round = query.state.data;
      if (round && round.score !== null && round.opponent !== null) return false;
      return round?.start && round.now < round.start ? 1000 : 3000;
    },
    retry: 1,
  });
  useEffect(() => {
    if (!draft && data?.questions.length && data.score === null) {
      setDraft({ ...newSession(data.questions, "duel", ["Multiplayer"], "Live", 0),
        deadline: Date.now() + Math.max(0, data.end - data.now) });
    }
  }, [data,draft]);
  async function finish(d: Draft) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try { setSent(await send(code,"finish", d.choices)); await refetch(); setFailure(false); }
    catch { setFailure(true); }
    finally { setBusy(false); submitting.current = false; }
  }
  const score = sent?.score ?? data?.score;
  const opponent = data?.opponent ?? sent?.opponent;
  const url = window.location.origin + "/quiz/play?room=" + encodeURIComponent(code);
  if (draft && score == null && !busy && !failure) {
    return <StudyPlayer uid={uid} session={draft} update={setDraft} finish={finish} opponentDone={opponent != null}/>;
  }
  return <section className="learner-panel status-panel mx-auto max-w-xl my-12">
    <p className="page-kicker">Multiplayer · 3 minutes</p>
    {!joined ? <>
      <h1 className="panel-heading">Ready to join?</h1>
      <p>You’ll both get the same questions. Joining starts the countdown for both players.</p>
      <button className="study-button" onClick={() => setJoined(true)}>Join round</button>
    </> : busy || isPending ? <p role="status">Connecting…</p>
      : failure && draft ? <button className="study-button" onClick={() => finish(draft)}>Retry submission</button>
      : isError ? <><p role="alert">{error.message}</p><button className="study-link" onClick={() => refetch()}>Reconnect</button></>
      : score != null ? <>
        <h1 className="page-title">{opponent == null ? "Waiting for your opponent" : score === opponent ? "It’s a tie" : score > opponent ? "You won!" : "Round complete"}</h1>
        <p>You scored {score} / {data.total}. {opponent != null && `Opponent scored ${opponent} / ${data.total}.`}</p>
      </> : !data.start ? <>
        <h1 className="panel-heading">Invite a player</h1>
        <p>Send this private link to one friend. Stay here until they join. The invitation lasts 30 minutes.</p>
        <input aria-label="Invitation link" readOnly value={url} className="study-select w-full" onFocus={e => e.target.select()}/>
        <button className="study-button" onClick={async () => {
          try { await navigator.clipboard.writeText(url); toast.success("Invite copied"); }
          catch { toast.error("Select the link above to copy it."); }
        }}>Copy invite link</button>
      </> : <p role="status">Round starts in {Math.max(0, Math.ceil((data.start-data.now)/1000))}…</p>}
    <Link className="study-link" href="/dashboard">Back to dashboard</Link>
  </section>;
}
