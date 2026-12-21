import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { AttemptReport, Summary } from "./quiz-report";

// Build the report on the device. No answer text, private notes or account IDs leave the browser.
export async function downloadReport(a: AttemptReport, data: Summary) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("QuizAI performance report");
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const forest = rgb(.11,.27,.23);
  const gold = rgb(.97,.83,.56);
  const muted = rgb(.29,.38,.34);
  const paper = rgb(.95,.97,.94);
  const white = rgb(1,1,1);
  const add = () => pdf.addPage([595,842]);
  let page = add();
  let top = 0;
  function text(value: string, x: number, y: number, size = 11, font = sans, color = forest) {
    page.drawText(value, { x, y: 842-y, size, font, color });
  }
  function rect(x: number, y: number, width: number, height: number, color = paper) {
    page.drawRectangle({ x, y: 842-y-height, width, height, color });
  }
  // Use browser font fallback for topic names outside the PDF standard character set.
  async function label(value: string, x: number, y: number, width: number, size = 11) {
    value = value.replace(/\s+/g, " ").trim();
    try {
      while (sans.widthOfTextAtSize(value, size) > width && value.length > 4) value = value.slice(0,-2) + "…";
      text(value, x, y, size);
    } catch {
      const c = document.createElement("canvas");
      c.width = width * 3;
      c.height = size * 6;
      const ctx = c.getContext("2d")!;
      ctx.scale(3,3);
      ctx.fillStyle = "#1d453b";
      ctx.font = size + "px sans-serif";
      ctx.fillText(value, 0, size * 1.3, width);
      const image = await pdf.embedPng(c.toDataURL());
      page.drawImage(image, { x, y: 842 - y - size*.7, width, height: size * 2 });
    }
  }
  function header() {
    rect(0,0,595,65,forest);
    text("QuizAI",40,42,25,bold,white);
    text("PERFORMANCE REPORT",425,37,10,bold,gold);
    text(data.date,40,814,10,sans,muted);
    text("QuizAI    /    " + pdf.getPageCount(),485,814,10,sans,muted);
    top = 100;
  }
  function fit(height: number) {
    if (top + height <= 785) return;
    page = add();
    header();
  }
  header();
  await label(data.label,40,110,510,20);
  rect(40,131,515,100);
  text(a.score + "%",55,200,41,bold);
  const cells = [
    ["Correct",data.correct],["Incorrect",data.incorrect],["Skipped",data.skipped],
    ["Active time",data.time],["Per question",data.average],
  ];
  cells.forEach(([key,value],i) => {
    const x = [190,302,415,190,302][i];
    const y = i < 3 ? 155 : 197;
    text(String(key),x,y,10,sans,muted);
    text(String(value),x,y+18,12,bold);
  });
  if (a.receipt) {
    text("Level " + a.receipt.newLevel,415,197,10,sans,muted);
    text("+" + a.receipt.xpAwarded + " XP",415,215,12,bold);
  }
  text(a.replay ? "Practice replay - no additional XP" : data.delta === null ? "First result on this topic set" :
    "Previous score " + a.previous?.score + "%   /   " + (data.delta > 0 ? "+" : "") + data.delta + " percentage points",40,256);
  top = 286;
  if (a.badges?.length) {
    text("Badges earned: " + a.badges.join("   /   "),40,top,11,bold);
    top += 29;
  }
  for (const [heading, groups] of [["Accuracy by topic",data.byTopic],["Accuracy by difficulty",data.byLevel]] as const) {
    fit(66);
    text(heading,40,top,19,bold);
    top += 29;
    for (const row of groups) {
      if (top+16 > 785) { fit(25); text(heading + " (continued)",40,top,16,bold); top += 29; }
      await label(row.name,40,top,228);
      rect(280,top-8,151,8);
      rect(280,top-8,151*row.percent/100,8,forest);
      text(row.correct + " / " + row.count,449,top);
      text(row.percent + "%",518,top,11,bold);
      top += 23;
    }
    top += 18;
  }
  fit(65);
  text("Recommended practice",40,top,19,bold);
  await label(data.focus.join(", ") || "Continue with a new practice set.",40,top+24,510);
  const bytes = await pdf.save();
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], {type:"application/pdf"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "QuizAI-report-" + a.createdAt.slice(0,10) + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}
