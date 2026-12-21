import mongoose, { Schema, type InferSchemaType } from "mongoose";

const quizAttemptSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    stream: { type: String, required: true },
    topics: { type: [String], required: true },
    score: { type: Number, required: true },
    totalQuestions: { type: Number, required: true },
    difficulty: { type: Number, required: true },
    dailyKey: String,
    sessionId: String,
    receipt: Schema.Types.Mixed,
    activeMs: { type: Number, min: 0 },
    mode: String,
    answers: {
      type: [
        {
          questionId: { type: Schema.Types.ObjectId, ref: "Question", required: true },
          selectedOption: { type: Number, required: true, min: -1 }, // -1 means skipped
          note: { type: String, maxlength: 2000 },
          snapshot: {
            type: new Schema({
              question: String, options: [String], answer: Number,
              explanation: String, concept: String, topic: String, difficulty: Number, stream: String,
            }, { _id: false }),
            default: undefined,
          },
          isCorrect: { type: Boolean, required: true },
        },
      ],
      default: [],
    },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  {
    versionKey: false,
    timestamps: false,
  }
);

quizAttemptSchema.index({ userId: 1, sessionId: 1 }, {
  unique: true, partialFilterExpression: { sessionId: { $type: "string" } },
});

// Only daily submissions use a reward key. Existing and adaptive attempts remain unrestricted.
quizAttemptSchema.index({ userId: 1, dailyKey: 1 }, {
  unique: true, partialFilterExpression: { dailyKey: { $type: "string" } },
});

// Compound index for dashboard queries: find({ userId }).sort({ createdAt: -1 })
quizAttemptSchema.index({ userId: 1, createdAt: -1 });

// We name it QuizAttempt inside ts, but collection is quiz_attempts
export type QuizAttemptDoc = InferSchemaType<typeof quizAttemptSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const QuizAttemptModel = mongoose.model("QuizAttempt", quizAttemptSchema);
