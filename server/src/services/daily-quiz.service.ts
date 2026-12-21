import { UserModel } from "../models/User.js";
import { QuizAttemptModel } from "../models/QuizAttempt.js";
import { AppError } from "../lib/AppError.js";
import { QuestionModel } from "../models/Question.js";
import { DailyQuizModel } from "../models/DailyQuiz.js";
import { generateQuestions } from "./ai.service.js";

/**
 * Configuration for the Daily Quiz Categories.
 * IDs match the enum in DailyQuizModel.
 */
export const CATEGORIES = [
  {
    id: "general_knowledge",
    name: "General Knowledge",
    prompt: "focus on history, geography, science, and stable world facts.",
    stream: "General",
    topics: ["History", "Geography", "Science", "General Culture"],
    subject: "General Knowledge",
    color: "emerald",
    theme: "emerald"
  },
  {
    id: "tech",
    name: "Tech",
    prompt: "focus on recent tech trends, engineering breakthroughs, and AI news.",
    stream: "Technology",
    topics: ["Software Engineering", "Artificial Intelligence", "Tech Industry"],
    subject: "Tech",
    color: "indigo",
    theme: "indigo"
  },
  {
    id: "maths",
    name: "Maths",
    prompt: "basic maths, arithmetic, and school level algebra.",
    stream: "General",
    topics: ["Arithmetic", "Algebra", "Quantitative Aptitude"],
    subject: "Maths",
    color: "rose",
    theme: "rose"
  },
  {
    id: "aptitude",
    name: "Aptitude",
    prompt: "logical reasoning and brain teasers.",
    stream: "General",
    topics: ["Logical Reasoning", "Analytical Thinking", "Verbal Aptitude"],
    subject: "Aptitude",
    color: "amber",
    theme: "amber"
  },
];
// Forced refresh for Render build pipeline
export class DailyQuizService {
  private static isRefreshing = false;
  private static lastRefreshAttempt = 0;
  private static REFRESH_COOLDOWN = 5 * 60 * 1000; // 5 minute cooldown

  /**
   * Generates new daily quizzes for all categories.
   * Runs at midnight (0 0 * * *).
   * Implemented with a lock to prevent concurrent runs.
   */
  static async refreshDailyQuizzes() {
    if (this.isRefreshing) {
      console.log("[daily-quiz] Refresh already in progress. Skipping.");
      return;
    }

    const nowTime = Date.now();
    if (nowTime - this.lastRefreshAttempt < this.REFRESH_COOLDOWN) {
      console.log("[daily-quiz] Refresh cooldown active. Skipping.");
      return;
    }

    this.isRefreshing = true;
    this.lastRefreshAttempt = nowTime;
    const now = new Date();
    const expiresAt = new Date(now);
    expiresAt.setUTCHours(24, 0, 0, 0);

    console.log(`[daily-quiz] Starting refresh cycle at ${now.toISOString()}...`);

    try {
      const newDailyQuizzes = [];

      // 1. Generate new content for each category
      for (const cat of CATEGORIES) {
        try {
          console.log(`[daily-quiz] Generating ${cat.name}...`);
          
          // Strictly 10 questions per the spec
          const questionCount = 10;
          let questions: any[] = [];
          
          try {
            // Try AI generation first
            questions = await generateQuestions({
              stream: cat.stream,
              topics: cat.topics,
              subject: cat.subject,
              difficulty: 3, 
              count: questionCount,
              skipInsert: true // We handle insertion into DailyQuizModel ourselves
            });
          } catch (aiError) {
            console.warn(`[daily-quiz] AI failed for ${cat.name}, using library fallback:`, aiError instanceof Error ? aiError.message : aiError);
            
            // Fallback: Pull from existing library
            questions = await QuestionModel.aggregate([
              { $match: { subject: cat.subject } },
              { $sample: { size: questionCount } }
            ]);
            
            if (questions.length === 0) {
              // Last ditch: pull ANY 10-20 questions
              questions = await QuestionModel.aggregate([
                { $sample: { size: questionCount } }
              ]);
            }
          }

          if (questions && questions.length > 0) {
            newDailyQuizzes.push({
              category: cat.id,
              questions: questions,
              generatedAt: now,
              expiresAt: expiresAt
            });
          }
        } catch (error) {
          console.error(`[daily-quiz] Critical failure generating ${cat.name}:`, error);
        }
      }

      // 2. SAFE ROTATION: Insert new first, then delete old (no zero-quiz window)
      if (newDailyQuizzes.length > 0) {
        // Upsert by category so TTL lag cannot block the daily refresh.
        for (const quiz of newDailyQuizzes) {
          await DailyQuizModel.findOneAndReplace(
            { category: quiz.category },
            quiz,
            { upsert: true, new: true }
          );
        }
        
        console.log(`[daily-quiz] Refresh cycle complete. Site is updated.`);
      } else {
        console.warn(`[daily-quiz] No quizzes were generated. Skipping rotation to protect existing content.`);
      }

    } finally {
      this.isRefreshing = false;
    }
  }

  /**
   * Fetches the 4 daily quizzes for the unified dashboard.
   */
  static async getDailyQuizzes() {
    const quizzes = await DailyQuizModel.find({ expiresAt: { $gt: new Date() } }).lean();
    
    // Background Refresh: If DB is empty, trigger generation but don't block the response.
    if (quizzes.length === 0) {
      console.log(`[daily-quiz] DB empty. Triggering background generation.`);
      // Run in background, do not await
      this.refreshDailyQuizzes().catch(err => console.error("[daily-quiz] Background refresh failed:", err));
    }
    
    // Calculate uniform expiration time for the frontend to show a countdown timer
    let globalExpiresAt = null;
    if (quizzes.length > 0 && quizzes[0].expiresAt) {
      globalExpiresAt = quizzes[0].expiresAt;
    }

    // Map to a more useful format for the frontend
    const result: Record<string, any> = {};
    
    // Initialize with placeholders if empty (fallback for brand new deployments)
    CATEGORIES.forEach(cat => {
      const found = quizzes.find(q => q.category === cat.id);
      if (found) {
        result[cat.id] = {
          id: found._id,
          title: `Daily ${cat.name}`,
          description: `Fresh ${cat.name} challenges for today.`,
          questionCount: found.questions.length,
          theme: cat.theme,
          color: cat.color,
          expiresAt: found.expiresAt,
          questions: found.questions.map((q: any) => ({ ...q, answer: undefined })) // Hide answers
        };
      }
    });

    return {
      quizzes: result,
      serverTime: new Date(),
      expiresAt: globalExpiresAt
    };
  }

  /**
   * Fetches a specific daily quiz by its category ID.
   */
  static async getDailyQuizByCategoryId(catId: string) {
    const quiz = await DailyQuizModel.findOne({ category: catId, expiresAt: { $gt: new Date() } }).lean();
    if (!quiz) return null;

    const cat = CATEGORIES.find(c => c.id === catId);
    
    return {
      _id: quiz._id,
      category: cat?.name || quiz.category,
      categoryKey: catId,
      expiresAt: quiz.expiresAt,
      title: `Daily ${cat?.name || quiz.category}`,
      theme: cat?.theme || "indigo",
      questions: quiz.questions,
      timePerQuestion: 30
    };
  }

  static async submit(userId: string, category: string, answers: { questionId: string; selectedOption: number }[], activeMs?: number) {
    const now = new Date();
    const quiz = await DailyQuizModel.findOne({ category, expiresAt: { $gt: now } }).lean();
    if (!quiz?.questions.length) {
      throw new AppError("This quest has expired. Open today's quests to play again.", 409, "QUEST_EXPIRED");
    }
    const choices = new Map(answers.map(a => [a.questionId, a.selectedOption]));
    if (choices.size !== answers.length || choices.size !== quiz.questions.length) {
      throw new AppError("The daily question set has changed. Reload the quest.", 409, "QUEST_CHANGED");
    }
    const graded = quiz.questions.map(q => {
      const selectedOption = choices.get(String(q._id));
      if (selectedOption === undefined || selectedOption >= q.options.length) {
        throw new AppError("The daily question set has changed. Reload the quest.", 409, "QUEST_CHANGED");
      }
      return { questionId: q._id, selectedOption, isCorrect: selectedOption === q.answer, snapshot: q };
    });
    const correct = graded.filter(a => a.isCorrect).length;
    const total = graded.length;
    const score = Math.round(100 * correct / total);
    const day = now.toISOString().slice(0, 10);
    const dailyKey = day + ":" + category;
    // Honor attempts from before dailyKey was introduced, including deployment day.
    const previous = await QuizAttemptModel.exists({
      userId, stream: "Daily Quest", topics: category, dailyKey: { $exists: false },
      createdAt: { $gte: new Date(day) },
    });
    if (!previous) {
      // Unique index and setOnInsert keep the first score even across concurrent submissions.
      await QuizAttemptModel.updateOne({ userId, dailyKey }, { $setOnInsert: {
        stream: "Daily Quest", topics: [category], score, totalQuestions: total,
        difficulty: 3, answers: graded, createdAt: now, mode: "daily", activeMs,
      } }, { upsert: true });
    }

    const amount = total >= 20 ? 100 : 50;
    const streak = await this.awardOnce(userId, category, now, previous ? 0 : amount);
    const saved = previous ?? await QuizAttemptModel.findOne({ userId, dailyKey }).select("_id").lean().orFail();
    if (streak.xpGained) {
      await QuizAttemptModel.updateOne({ _id: saved._id }, { $set: { receipt: {
        xpAwarded: streak.xpGained, newLevel: streak.currentLevel, totalXp: streak.totalXp,
        levelChange: streak.levelChange, firstWeek: streak.firstWeek,
        streak: streak.currentStreak, bestStreak: streak.bestStreak,
      } } });
    }
    return {
      attemptId: String(saved._id),
      score, correct, total, streak,
      results: graded.map(a => ({
        question: a.snapshot.question, isCorrect: a.isCorrect,
        correctAnswer: a.snapshot.answer, userAnswer: a.selectedOption,
      })),
    };
  }

  // Store one date per category. A retry can finish a previously interrupted award
  // without incrementing XP twice. The streak and level change in the same write.
  private static async awardOnce(userId: string, category: string, now: Date, amount: number) {
    const day = now.toISOString().slice(0, 10);
    const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
    const field = "dailyAwards." + category;
    await UserModel.updateOne({ userId }, { $setOnInsert: { userId } }, { upsert: true });
    const before = amount ? await UserModel.findOneAndUpdate(
      { userId, $or: [{ [field]: { $exists: false } }, { [field]: { $lt: day } }] },
      [
        { $set: {
          [field]: day,
          xp: { $add: [{ $ifNull: ["$xp", 0] }, amount] },
          currentStreak: { $switch: {
            branches: [
              { case: { $eq: ["$lastActiveDate", day] }, then: "$currentStreak" },
              { case: { $eq: ["$lastActiveDate", yesterday] }, then: { $add: ["$currentStreak", 1] } },
            ], default: 1,
          } },
          lastActiveDate: day,
        } },
        { $set: {
          currentLevel: { $add: [{ $floor: { $divide: ["$xp", 100] } }, 1] },
          bestStreak: { $max: ["$bestStreak", "$currentStreak"] },
        } },
      ], { new: false }
    ) : null;
    const user = await UserModel.findOne({ userId }).orFail();
    return {
      currentStreak: user.currentStreak, bestStreak: user.bestStreak,
      isNewStreak: !!before && before.lastActiveDate !== day,
      xpGained: before ? amount : 0, totalXp: user.xp, currentLevel: user.currentLevel,
      firstWeek: !!before && before.bestStreak < 7 && user.bestStreak >= 7,
      levelChange: before ? Math.floor((before.xp + amount) / 100) + 1 - before.currentLevel : 0,
      didLevelUp: !!before && Math.floor((before.xp + amount) / 100) + 1 > before.currentLevel,
    };
  }
}
