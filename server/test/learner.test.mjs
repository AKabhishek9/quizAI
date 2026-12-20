// Run after npm run build with QUIZ_TEST_URI pointing to a local MongoDB server.
import test from "node:test";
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
import { SubmitQuizSchema, DailySubmitSchema } from "../dist/middleware/validate.js";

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
  await t.test("concurrent daily submissions, practice, snapshots, rollover and second category", async () => {
    const create = category => Daily.create({ category, questions: [q], expiresAt: new Date(Date.now() + 600000) });
    const quiz = await create("maths");
    const answer = (doc, selectedOption) => DailySubmitSchema.parse({ answers: [
      { questionId: String(doc.questions[0]._id), selectedOption },
    ] }).answers;
    const userId = "daily";
    const submit = () => DailyQuizService.submit(userId, "maths", answer(quiz, 0));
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
    const tech = await create("tech");
    await DailyQuizService.submit(userId, "tech", answer(tech, 0));
    const user = await Users.findOne({ userId });
    assert.deepEqual([user.xp, user.currentStreak, user.currentLevel], [100, 1, 2]);
  });
});
