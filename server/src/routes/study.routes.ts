import { Router } from "express";
import { randomUUID } from "node:crypto";
import mongoose, { Schema } from "mongoose";
import { z } from "zod";
import { validateBody } from "../middleware/validate.js";
import { QuestionModel } from "../models/Question.js";
import { DailyQuizModel } from "../models/DailyQuiz.js";
import { QuizAttemptModel } from "../models/QuizAttempt.js";
import { AppError } from "../lib/AppError.js";

const reportSchema = new Schema({
  userId: String, questionId: Schema.Types.ObjectId, reason: String, question: String,
}, { timestamps: true });
reportSchema.index({ userId: 1, questionId: 1 }, { unique: true });
const Report = mongoose.model("QuestionReport", reportSchema);

const roomSchema = new Schema({
  code: { type: String, unique: true, required: true },
  host: { type: String, required: true }, guest: String,
  questionIds: [Schema.Types.ObjectId],
  start: Date, hostScore: Number, guestScore: Number,
  expiresAt: { type: Date, expires: 0, required: true },
});
const Room = mongoose.model("StudyRoom", roomSchema);

const router = Router();
const id = z.string().regex(/^[0-9a-f]{24}$/);
const projection = "question options topic concept difficulty";

router.get("/revision", async (req, res) => {
  // Consider only the latest answer per question. A successful retry retires a mistake.
  const missed = await QuizAttemptModel.aggregate([
    { $match: { userId: req.user!.uid, stream: { $ne: "Daily Quest" } } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $unwind: "$answers" },
    { $group: { _id: "$answers.questionId", correct: { $first: "$answers.isCorrect" }, date: { $first: "$createdAt" } } },
    { $match: { correct: false } }, { $sort: { date: -1 } }, { $limit: 100 },
  ]);
  const questions = await QuestionModel.find({ _id: { $in: missed.map(q => q._id) } }).select(projection).lean();
  const byId = new Map(questions.map(q => [String(q._id), q]));
  res.json({ success: true, data: missed.map(q => byId.get(String(q._id))).filter(Boolean).slice(0, 20) });
});

router.post("/check", validateBody(z.object({ questionId: id, choice: z.number().int().min(0).max(5) })), async (req, res) => {
  const q = await QuestionModel.findById(req.body.questionId).select("options answer explanation").lean();
  if (!q || req.body.choice >= q.options.length) throw new AppError("Question unavailable", 400, "INVALID_QUESTION");
  res.json({ success: true, data: { answer: q.answer, explanation: q.explanation || "" } });
});

router.post("/report", validateBody(z.object({ questionId: id, reason: z.string().trim().min(2).max(500) })), async (req, res) => {
  const { questionId, reason } = req.body;
  const entry = await QuestionModel.findById(questionId).select("question").lean();
  const text = entry?.question ?? (await DailyQuizModel.findOne({ "questions._id": questionId }).lean())
    ?.questions.find(q => String(q._id) === questionId)?.question;
  if (!text) throw new AppError("Question unavailable", 404, "NOT_FOUND");
  await Report.updateOne({ userId: req.user!.uid, questionId }, { $set: { reason, question: text } }, { upsert: true });
  res.json({ success: true });
});

// Two-player rounds are independent of XP and personal rankings. Both players
// receive the same questions, start time and deadline. Only the server grades.
router.post("/rooms", validateBody(z.object({ ids: z.array(id).min(1).max(20) })), async (req, res) => {
  const questionIds = req.body.ids;
  if (await QuestionModel.countDocuments({ _id: { $in: questionIds } }) !== questionIds.length) {
    throw new AppError("Some questions are unavailable.", 400, "INVALID_SET");
  }
  const room = await Room.create({
    host: req.user!.uid, code: randomUUID(), questionIds, expiresAt: new Date(Date.now() + 30 * 60000),
  });
  res.json({ success: true, data: { code: room.code } });
});

const round = z.object({
  action: z.enum(["join", "status", "finish"]),
  choices: z.array(z.number().int().min(-1).max(5)).max(20).optional(),
});
router.post("/rooms/:code", validateBody(round), async (req, res) => {
  const uid = req.user!.uid;
  const filter = { code: String(req.params.code), expiresAt: { $gt: new Date() } };
  if (req.body.action === "join") {
    await Room.updateOne({ ...filter, start: null, host: { $ne: uid } }, {
      $set: { guest: uid, start: new Date(Date.now() + 5000), expiresAt: new Date(Date.now() + 30 * 60000) },
    });
  }
  const room = await Room.findOne({ ...filter, $or: [{ host: uid }, { guest: uid }] }).lean();
  if (!room) throw new AppError("This round is full or has expired.", 404, "NO_ROOM");
  const host = uid === room.host;
  const mine = host ? "hostScore" : "guestScore";
  const theirs = host ? "guestScore" : "hostScore";
  const start = room.start?.getTime() ?? 0;
  const end = start + 180000;
  const docs = start && Date.now() >= start && room[mine] == null
    ? await QuestionModel.find({ _id: { $in: room.questionIds } }).lean() : [];
  const questions = room.questionIds.map(id => docs.find(q => q._id.equals(id))).filter(q => !!q);
  if (req.body.action === "finish" && room[mine] == null) {
    const choices = req.body.choices;
    if (!start || Date.now() < start || !choices || choices.length !== room.questionIds.length || questions.length !== choices.length) {
      throw new AppError("The round is not ready.", 400, "NOT_READY");
    }
    const score = Date.now() > end + 5000 ? 0 : questions.filter((q, i) => q.answer === choices[i]).length;
    const saved = await Room.findOneAndUpdate({ ...filter, [mine]: null }, { $set: { [mine]: score } }, { new: true });
    room[mine] = saved?.[mine] ?? (await Room.findOne(filter))?.[mine];
  }
  const finished = !!start && Date.now() > end + 5000;
  res.json({ success: true, data: {
    total: room.questionIds.length, start, end, now: Date.now(),
    score: room[mine] ?? (finished ? 0 : null), opponent: room[theirs] ?? (finished ? 0 : null),
    questions: questions.map(({ _id, question, options, topic, concept, difficulty }) =>
      ({ _id, question, options, topic, concept, difficulty })),
  } });
});
export default router;
