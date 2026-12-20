import { Router } from "express";
import { getUserDashboard, getHistory, getLeaderboard } from "../controllers/user.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

import { UserModel } from "../models/User.js";
import { z } from "zod";
import { validateBody } from "../middleware/validate.js";

const router = Router();

// Dashboard data endpoint
router.get("/user/dashboard", requireAuth, getUserDashboard);
router.put("/user/goal", requireAuth, validateBody(z.object({ goal: z.number().int().min(1).max(200) })), async (req, res) => {
  const user = await UserModel.findOneAndUpdate({ userId: req.user!.uid }, { $set: { dailyGoal: req.body.goal } }, { upsert: true, new: true });
  res.json({ success: true, data: { goal: user.dailyGoal } });
});
router.get("/user/history", requireAuth, getHistory);
router.get("/leaderboard", requireAuth, getLeaderboard);

export default router;
