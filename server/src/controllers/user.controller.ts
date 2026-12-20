import type { PipelineStage } from "mongoose";
import type { Request, Response, NextFunction } from "express";
import { UserModel } from "../models/User.js";
import { QuizAttemptModel } from "../models/QuizAttempt.js";

interface CategoryPerformance {
  category: string;
  score: number;
  total: number;
  percentage: number;
}

interface UserProfileResponse {
  name: string; // Fake name until Firebase user profile supports DB name extension
  level: number;
  xp: number;
  xpToNextLevel: number;
}

interface UserStatsResponse {
  totalQuizzes: number;
  averageScore: number;
  currentStreak: number;
  bestStreak: number;
  rank: number | null;
  hasPerfect: boolean;
  bestScore: number;
  dailyGoal: number;
  today: string;
  activity: { date: string; quizzes: number; correct: number; questions: number; answered: number }[];
  weakConcepts: CategoryPerformance[];
  totalQuestions: number;
  totalCorrect: number;
  weeklyScores: { day: string; score: number }[];
  categoryPerformance: CategoryPerformance[];
}

const PAGE_SIZE = 10;
function pageNumber(value: unknown) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n <= 1_000_000 ? n : 1;
}

// Rank the entire rolling week before filtering names or paging. Ties use 1, 1, 3.
function weeklyRanks(): PipelineStage[] {
  return [
    { $match: { createdAt: { $gte: new Date(Date.now() - 7 * 86400000) } } },
    { $group: {
      _id: "$userId",
      totalScore: { $sum: "$score" },
      totalQuizzes: { $sum: 1 },
      avgAccuracy: { $avg: "$score" },
    } },
    { $setWindowFields: { sortBy: { totalScore: -1 }, output: { rank: { $rank: {} } } } },
  ];
}

function recentAttempts(userId: string, page = 1) {
  return QuizAttemptModel.find({ userId })
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
    .select("score totalQuestions stream createdAt difficulty topics").lean();
}

type Attempt = Awaited<ReturnType<typeof recentAttempts>>[number];
function summary(a: Attempt) {
  return {
    id: String(a._id), quizTitle: a.stream, topics: a.topics,
    difficulty: a.difficulty <= 2 ? "easy" : a.difficulty >= 4 ? "hard" : "medium",
    score: a.score, totalQuestions: a.totalQuestions, date: a.createdAt,
  };
}

export const getHistory = async (req: Request, res: Response) => {
  const userId = req.user!.uid;
  const page = pageNumber(req.query.page);
  const [attempts, total] = await Promise.all([
    recentAttempts(userId, page), QuizAttemptModel.countDocuments({ userId }),
  ]);
  res.json({ success: true, data: { items: attempts.map(summary), total, page, pageSize: PAGE_SIZE } });
};

export const getUserDashboard = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user!.uid;

    const userName = req.user!.name || req.user!.email?.split("@")[0] || "Student";
    const userEmail = req.user!.email || "";

    const user = await UserModel.findOneAndUpdate(
      { userId },
      { 
        $set: { 
          name: userName,
          email: userEmail
        },
        $setOnInsert: { 
          userId,
          currentLevel: 1 
        } 
      },
      { upsert: true, new: true }
    );

    // Reset streak if inactive for more than a day
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split("T")[0];

    if (
      user.lastActiveDate &&
      user.lastActiveDate !== todayStr &&
      user.lastActiveDate !== yesterdayStr &&
      user.currentStreak > 0
    ) {
      user.currentStreak = 0;
      await user.save();
    }

    const [attempts, [lifetime], [standing], activity] = await Promise.all([
      recentAttempts(userId),
      QuizAttemptModel.aggregate([
        { $match: { userId } },
        { $group: {
          _id: null,
          totalQuizzes: { $sum: 1 },
          averageScore: { $avg: "$score" },
          bestScore: { $max: "$score" },
          totalQuestions: { $sum: "$totalQuestions" },
          totalCorrect: { $sum: { $size: { $filter: {
            input: { $ifNull: ["$answers", []] }, as: "answer", cond: "$$answer.isCorrect",
          } } } },
        } },
      ]),
      QuizAttemptModel.aggregate([...weeklyRanks(), { $match: { _id: userId } }]),
      QuizAttemptModel.aggregate([
        { $match: { userId, createdAt: { $gte: new Date(Date.parse(todayStr) - 90 * 86400000) } } },
        { $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
          quizzes: { $sum: 1 },
          questions: { $sum: "$totalQuestions" },
          answered: { $sum: { $size: { $filter: {
            input: { $ifNull: ["$answers", []] }, as: "a", cond: { $gte: ["$$a.selectedOption", 0] },
          } } } },
          correct: { $sum: { $size: { $filter: {
            input: { $ifNull: ["$answers", []] }, as: "a", cond: "$$a.isCorrect",
          } } } },
        } },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, date: "$_id", quizzes: 1, questions: 1, answered: 1, correct: 1 } },
      ]),
    ]);
    
    // 1. Compile User Profile
    const profile: UserProfileResponse = {
      name: user.name,
      level: user.currentLevel,
      xp: user.xp || 0,
      xpToNextLevel: user.currentLevel * 100,
    };

    // 2. Compile Category Performance from conceptStats (which represents true historic mastery)
    const categoryPerformance: CategoryPerformance[] = [];
    if (user.conceptStats) {
      Array.from(user.conceptStats.entries()).forEach(([concept, stats]) => {
        if (stats.attempted > 0) {
          categoryPerformance.push({
            category: concept,
            score: stats.correct,
            total: stats.attempted,
            percentage: Math.round((stats.correct / stats.attempted) * 100),
          });
        }
      });
    }
    // Sort so best are first, take top 6
    categoryPerformance.sort((a, b) => b.percentage - a.percentage);
    const topCategories = categoryPerformance.slice(0, 6);

    // The trend is a recent sample. Totals and awards use every attempt.
    const weeklyScores = attempts.slice().reverse().map((v) => ({
      day: v.createdAt
        ? new Date(v.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "N/A",
      score: v.score,
    }));

    const stats: UserStatsResponse = {
      totalQuizzes: lifetime?.totalQuizzes ?? 0,
      averageScore: Math.round(lifetime?.averageScore ?? 0),
      hasPerfect: lifetime?.bestScore === 100,
      bestScore: lifetime?.bestScore ?? 0,
      dailyGoal: user.dailyGoal ?? 20,
      today: todayStr,
      activity,
      weakConcepts: categoryPerformance.filter(item => item.percentage < 70).slice(-3).reverse(),
      currentStreak: user.currentStreak || 0,
      bestStreak: user.bestStreak || 0,
      rank: standing?.rank ?? null,
      totalQuestions: lifetime?.totalQuestions ?? 0,
      totalCorrect: lifetime?.totalCorrect ?? 0,
      weeklyScores,
      categoryPerformance: topCategories,
    };

    const history = attempts.slice(0, 5).map(summary);

    res.json({
      success: true,
      data: {
        profile,
        stats,
        history,
      }
    });
  } catch (err) {
    next(err);
  }
};


export const getLeaderboard = async (req: Request, res: Response) => {
  const page = pageNumber(req.query.page);
  const search = String(req.query.search ?? "").trim().slice(0, 80);
  const matchName = { $match: { $expr: { $gte: [
    { $indexOfCP: [{ $toLower: "$name" }, { $literal: search.toLowerCase() }] }, 0,
  ] } } };
  const [result] = await QuizAttemptModel.aggregate([
    ...weeklyRanks(),
    { $lookup: { from: "users", localField: "_id", foreignField: "userId", as: "profile" } },
    { $project: {
      _id: 0, userId: "$_id", rank: 1, totalScore: 1, totalQuizzes: 1,
      avgAccuracy: { $round: ["$avgAccuracy", 1] },
      name: { $ifNull: [{ $arrayElemAt: ["$profile.name", 0] }, "Scholar"] },
      level: { $ifNull: [{ $arrayElemAt: ["$profile.currentLevel", 0] }, 1] },
    } },
    { $sort: { totalScore: -1, userId: 1 } },
    { $facet: {
      leaders: [{ $limit: 3 }],
      me: [{ $match: { userId: req.user!.uid } }],
      matches: [
        matchName,
        { $group: { _id: null, count: { $sum: 1 } } },
      ],
      players: [
        matchName,
        { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE },
      ],
    } },
  ]);
  res.json({ success: true, data: {
    items: result.players, total: result.matches[0]?.count ?? 0, page, pageSize: PAGE_SIZE,
    leaders: result.leaders, myRank: result.me[0]?.rank ?? null,
  } });
};
