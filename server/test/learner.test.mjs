// Run after npm run build with QUIZ_TEST_URI pointing to a local MongoDB server.
import test from "node:test";
import express from "express";
import { once } from "node:events";
import studyRouter from "../dist/routes/study.routes.js";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { QuizAttemptModel as Attempts } from "../dist/models/QuizAttempt.js";
import { DailyQuizModel as Daily } from "../dist/models/DailyQuiz.js";
import { UserModel as Users } from "../dist/models/User.js";
import { QuestionModel as Questions } from "../dist/models/Question.js";
import { DailyQuizService } from "../dist/services/daily-quiz.service.js";
import { getQuizAttemptById, submitQuiz } from "../dist/services/quiz.service.js";
import { getUserDashboard, getHistory, getLeaderboard } from "../dist/controllers/user.controller.js";
import { saveReviewNote } from "../dist/controllers/quiz.controller.js";
import { SubmitQuizSchema, DailySubmitSchema, ReviewNoteSchema } from "../dist/middleware/validate.js";

async function read(handler, uid, query = {}) {
  let data;
  await handler({ user: { uid, name: uid }, query }, { json: body => { data = body.data; } }, err => { throw err; });
  return data;
}

test("learner data", async t => {
  const uri = process.env.QUIZ_TEST_URI;
  assert.match(uri ?? "", /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\//);
  const dbName = "quiz_test_" + randomUUID();
  await mongoose.connect(uri, { dbName });
  t.after(async () => {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all([Attempts.init(), Users.init(), Questions.init(), Daily.init()]);
  const base = { stream: "History", topics: ["History"], score: 50, totalQuestions: 2, difficulty: 2 };
  const questionId = new mongoose.Types.ObjectId();
  await t.test("61 attempts, oldest perfect score, 5 previews, 10 trend points, 7 distinct pages", async () => {
    await Attempts.insertMany(Array.from({ length: 61 }, (_, n) => ({
      ...base, userId: "learner", score: n ? 50 : 100, createdAt: new Date(Date.now() - (70 - n) * 86400000),
      answers: [true, !n].map(isCorrect => ({ questionId, selectedOption: 1, isCorrect })),
    })));
    const { stats, history } = await read(getUserDashboard, "learner");
    assert.deepEqual([stats.totalQuizzes, stats.totalQuestions, stats.totalCorrect, stats.averageScore,
      stats.hasPerfect, stats.rank, history.length, stats.weeklyScores.length], [61, 122, 62, 51, true, null, 5, 10]);
    const pages = await Promise.all(Array.from({ length: 7 }, (_, i) => read(getHistory, "learner", { page: i + 1 })));
    assert.equal(new Set(pages.flatMap(p => p.items.map(item => item.id))).size, 61);
    assert.equal(pages[6].items[0].score, 100);
    assert.equal((await read(getHistory, "other")).total, 0);
  });
  await t.test("global search, rank past 20, ties and literal search", async () => {
    const players = Array.from({ length: 25 }, (_, i) => "player" + i);
    await Users.insertMany(players.map(userId => ({ userId, name: userId })));
    await Attempts.insertMany(players.map((userId, i) => ({ ...base, userId, score: 100 - (i === 1 ? 0 : i) })));
    const board = await read(getLeaderboard, "player24", { page: 3 });
    assert.deepEqual(board.leaders.map(p => p.rank), [1, 1, 3]);
    assert.equal(board.myRank, 25);
    assert.equal(board.items.length, 5);
    assert.equal((await read(getUserDashboard, "player1")).stats.rank, 1);
    const search = await read(getLeaderboard, "player0", { search: "PLAYER24" });
    assert.equal(search.items[0].rank, 25);
    assert.equal((await read(getLeaderboard, "player0", { search: ".*" })).total, 0);
  });
  const q = { question: "What is 1+1?", options: ["2", "4"], answer: 0, topic: "Addition",
    concept: "Numbers", stream: "Math", subject: "Math", difficulty: 3, explanation: "One plus one equals two." };
  await t.test("adaptive skips count toward totals and review includes explanation", async () => {
    const docs = await Questions.insertMany([q, { ...q, question: "One plus one?" }]);
    const answers = docs.map((doc, i) => ({ questionId: String(doc._id), selectedOption: -i }));
    const result = await submitQuiz({ userId: "custom", ...SubmitQuizSchema.parse({ answers }) });
    assert.deepEqual([result.total, result.score, result.accuracy], [2, 1, 50]);
    const review = await getQuizAttemptById(result.attemptId);
    assert.equal(review.answers[0].question.explanation, q.explanation);
    assert.equal(review.answers[1].selectedOption, -1);
  });
  await t.test("a repeated submission counts once, and skipped answers do not advance the daily goal", async () => {
    const docs = await Questions.find().limit(2);
    const payload = { userId: "custom", sessionId: randomUUID(), answers: docs.map((q,i) => ({questionId: String(q._id), selectedOption: i-1})) };
    const responses = await Promise.all(Array.from({length: 4}, () => submitQuiz(payload)));
    assert.equal(new Set(responses.map(r => r.attemptId)).size, 1);
    const { stats } = await read(getUserDashboard, "custom");
    assert.equal(stats.totalQuizzes, 2);
    assert.equal(stats.dailyGoal, 20);
    assert.deepEqual(stats.activity, [{ date: stats.today, questions: 4, correct: 2, quizzes: 2, answered: 2 }]);
    assert.equal(stats.weakConcepts[0].percentage, 50);
    assert.equal((await Users.findOne({ userId: "custom" })).xp, 100);
  });

  await t.test("revision, feedback, reports and private two-player rounds", async subtest => {
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = { uid: req.headers.player }; next(); });
    app.use(studyRouter);
    app.use((err, _req, res, _next) => res.status(err.statusCode || 500).json({ error: err.message }));
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    subtest.after(() => {
      server.closeAllConnections();
      server.close();
    });
    const send = async (player, path, body, status = 200) => {
      const response = await fetch("http://127.0.0.1:" + server.address().port + path, {
        method: body ? "POST" : "GET", headers: { player, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await response.json();
      assert.equal(response.status, status, json.error);
      return json.data;
    };
    const missed = await send("custom", "/revision");
    assert.equal(missed.length, 1);
    assert.equal(missed[0].answer, undefined);
    assert.deepEqual(await send("other", "/revision"), []);
    const questionId = missed[0]._id;
    assert.equal((await send("custom", "/check", {questionId, choice: 1})).answer, 0);
    await send("custom", "/report", {questionId, reason:"Typo"});
    assert.equal(await mongoose.model("QuestionReport").countDocuments(), 1);
    const { code } = await send("custom", "/rooms", { ids:[questionId] });
    const path = "/rooms/" + code;
    const host = await send("custom", path, { action:"status" });
    assert.equal(host.start, 0);
    const guest = await send("guest", path, { action:"join" });
    assert.ok(guest.start > 0);
    await send("third", path, {action:"join"}, 404);
    await send("custom", path, {action:"finish", choices:[0]}, 400);
    await mongoose.model("StudyRoom").updateOne({ code }, { start: new Date(Date.now()-500) });
    const live = await send("guest", path, { action:"status" });
    assert.equal(live.questions[0]._id, questionId);
    assert.equal(live.questions[0].answer, undefined);
    assert.equal((await send("guest", path, {action:"finish", choices:[1]})).score, 0);
    assert.equal((await send("guest", path, {action:"finish", choices:[0]})).score, 0);
    const final = await send("custom", path, {action:"finish", choices:[0]});
    assert.deepEqual([final.score, final.opponent], [1,0]);
  });

  await t.test("results keep question details, timing, comparisons, level changes and private notes", async () => {
    const userId = "review";
    await Users.create({ userId, xp: 850, currentLevel: 9 });
    const doc = await Questions.create({ ...q, topic:"Fractions", difficulty: 5 });
    const id = String(doc._id);
    const make = selectedOption => submitQuiz({ userId, ...SubmitQuizSchema.parse({
      mode: "exam", activeMs: 38500, answers: [{ questionId: id, selectedOption }],
    }) });
    const first = await make(-1);
    const early = await getQuizAttemptById(first.attemptId, userId);
    assert.equal(early.previous, null);
    assert.deepEqual(early.badges, ["First Steps"]);
    assert.equal(early.activeMs, 38500);
    assert.equal(early.mode, "exam");
    await Attempts.create({ ...base, userId });
    const second = await make(0);
    await Questions.deleteOne({ _id: doc._id });
    const report = await getQuizAttemptById(second.attemptId, userId);
    assert.equal(report.answers[0].question.difficulty, 5);
    assert.equal(report.answers[0].question.explanation, q.explanation);
    assert.deepEqual(report.badges, ["Flawless","Mastery"]);
    assert.equal(report.receipt.totalXp, 950);
    assert.equal(report.previous.score, 0);
    assert.equal(await getQuizAttemptById(second.attemptId, "someone-else"), null);
    const update = (uid, note) => saveReviewNote({
      user:{ uid }, params:{id:second.attemptId}, body:ReviewNoteSchema.parse({questionId:id,note}),
    }, { json: () => {} });
    await assert.rejects(update("other", "invalid"), /Answer not found/);
    await update(userId, "  Check my denominators.  ");
    assert.equal((await getQuizAttemptById(second.attemptId,userId)).answers[0].note, "Check my denominators.");
    await update(userId, "");
    assert.equal((await getQuizAttemptById(second.attemptId,userId)).answers[0].note, "");
    assert.equal(ReviewNoteSchema.safeParse({ questionId:id, note:"a".repeat(2001) }).success, false);
    assert.equal(SubmitQuizSchema.safeParse({ activeMs: -1, answers:[{questionId:id,selectedOption:0}] }).success,false);
  });

  await t.test("concurrent daily submissions, practice, snapshots, rollover and second category", async () => {
    const create = category => Daily.create({ category, questions: [q], expiresAt: new Date(Date.now() + 600000) });
    const quiz = await create("maths");
    const answer = (doc, selectedOption) => DailySubmitSchema.parse({ answers: [
      { questionId: String(doc.questions[0]._id), selectedOption },
    ] }).answers;
    const userId = "daily";
    const submit = () => DailyQuizService.submit(userId, "maths", answer(quiz, 0), 45000);
    const results = await Promise.all(Array.from({ length: 8 }, submit));
    assert.equal(results.reduce((sum, r) => sum + r.streak.xpGained, 0), 50);
    const retry = await DailyQuizService.submit(userId, "maths", answer(quiz, -1));
    assert.equal(retry.streak.xpGained, 0);
    assert.equal(retry.score, 0);
    assert.equal(await Attempts.countDocuments({ userId }), 1);
    const attempt = await Attempts.findOne({ userId });
    assert.equal(attempt.score, 100);
    await Daily.deleteOne({ _id: quiz._id });
    await create("maths");
    await assert.rejects(submit, /changed/);
    const review = await getQuizAttemptById(attempt._id);
    assert.equal(review.answers[0].question.explanation, q.explanation);
    assert.equal(review.answers[0].question.difficulty, 3);
    assert.equal(review.activeMs, 45000);
    assert.equal(review.receipt.xpAwarded, 50);
    assert.equal(review._id, retry.attemptId);
    assert.deepEqual(review.badges, ["First Steps", "Flawless"]);
    const tech = await create("tech");
    await DailyQuizService.submit(userId, "tech", answer(tech, 0));
    const user = await Users.findOne({ userId });
    assert.deepEqual([user.xp, user.currentStreak, user.currentLevel], [100, 1, 2]);
  });
});
