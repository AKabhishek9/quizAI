"use client";

import { useEffect, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AttemptReport, Summary } from "@/lib/quiz-report";

export function ShareCard({ report, data, close }: { report: AttemptReport; data: Summary; close: () => void }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [image, setImage] = useState("");
  const [file, setFile] = useState<File>();
  useEffect(() => {
    const c = canvas;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let cancelled = false;
    const style = getComputedStyle(c);
    const heading = style.getPropertyValue("--font-heading").trim() || style.fontFamily;
    const body = style.fontFamily;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      ctx.fillStyle = "#193f35";
      ctx.fillRect(0,0,1080,680);
      ctx.fillStyle = "#ffffff0a";
      for (let i=0; i<1080; i+=40) {
        ctx.fillRect(i,0,1,680);
        ctx.fillRect(0,i,1080,1);
      }
      const text = (str: string, x: number, y: number, font: string, color = "#fffdf5") => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.fillText(str, x, y, 940);
      };
      text("QuizAI", 68, 104, `900 54px ${heading}`);
      ctx.textAlign = "right";
      text(data.date, 1012, 99, `500 30px ${body}`, "#cae1d5");
      ctx.textAlign = "left";
      text(report.score + "%", 60, 334, `900 180px ${heading}`, "#f5d294");
      const label = data.label.length > 48 ? data.label.slice(0,45) + "…" : data.label;
      text(label, 68, 443, `800 60px ${heading}`);
      ctx.fillStyle = "#ffffff55";
      ctx.fillRect(68,505,944,2);
      text(data.correct + " of " + report.totalQuestions + " correct", 68, 603, `750 36px ${body}`);
      ctx.textAlign = "right";
      text(report.replay ? "Practice replay" : "Quiz results", 1012, 603, `500 32px ${body}`, "#cae1d5");
      setImage(c.toDataURL("image/png"));
      c.toBlob(blob => { if (!cancelled && blob) setFile(new File([blob], "QuizAI-score.png", { type: "image/png" })); });
    });
    return () => { cancelled = true; };
  }, [canvas, data.label, data.date, data.correct, report]);
  async function share() {
    if (!file) return;
    try { await navigator.share({ title: "My QuizAI result", files: [file] }); }
    catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) toast.error("Couldn’t share. Download the card instead.");
    }
  }
  return <Dialog open onOpenChange={value => { if (!value) close(); }}>
    <DialogContent>
      <DialogHeader><DialogTitle>Share your score</DialogTitle></DialogHeader>
      <canvas ref={setCanvas} width={1080} height={680} className="rounded-xl w-full" aria-label={data.label + " score " + report.score + "%"}/>
      <p className="text-sm text-muted-foreground">Only the card above is shared. Your answers and notes stay private.</p>
      <div className="flex gap-3 flex-wrap">
        {file && navigator.canShare?.({ files: [file] }) && <button className="study-button" onClick={share}><Share2 size={16}/>Share card</button>}
        {image && <a href={image} download="QuizAI-score.png" className="study-link"><Download size={16}/>Download PNG</a>}
      </div>
    </DialogContent>
  </Dialog>;
}
