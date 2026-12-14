export const config = {
  methods: ["POST"],
  rule: "public",
  timeoutMs: 10000,
  description: "Submit an answer for the active question and calculate speed-based points",
};

const GRACE_BUFFER_MS = 1500;

/**
 * @param {import('./padibase').PadiRequest} req
 * @param {import('./padibase').PadiContext} ctx
 */
export default function handler(req, ctx) {
  const { quiz_id, question_id, participant_id, player_token, selected_option } = req.body || {};

  if (!quiz_id || !question_id || !participant_id || !player_token || selected_option === undefined) {
    return ctx.error(
      "quiz_id, question_id, participant_id, player_token, and selected_option are required",
      400
    );
  }

  const participant = ctx.db.queryOne(
    "SELECT id, quiz_id, nickname, player_token, score FROM participants WHERE id = ?",
    [participant_id]
  );
  if (!participant || participant.quiz_id !== quiz_id) {
    return ctx.error("Participant not found in this quiz", 404);
  }
  if (participant.player_token !== player_token) {
    return ctx.error("Invalid player_token", 403);
  }

  const quiz = ctx.db.queryOne(
    "SELECT id, status, current_question_id, question_started_at FROM quizzes WHERE id = ?",
    [quiz_id]
  );
  if (!quiz) return ctx.error("Quiz not found", 404);
  if (quiz.status !== "active") {
    return ctx.error("Quiz is not currently active", 400);
  }
  if (quiz.current_question_id !== question_id) {
    return ctx.error("Submitted question is not the active question", 400);
  }

  const existingAnswer = ctx.db.queryOne(
    "SELECT id FROM answers WHERE participant_id = ? AND question_id = ?",
    [participant_id, question_id]
  );
  if (existingAnswer) {
    return ctx.error("You have already answered this question", 409);
  }

  const question = ctx.db.queryOne(
    "SELECT id, quiz_id, correct_option, time_limit, max_points FROM questions WHERE id = ? AND quiz_id = ?",
    [question_id, quiz_id]
  );
  if (!question) return ctx.error("Question not found", 404);

  const startedMs = Date.parse(quiz.question_started_at);
  const nowMs = Date.now();
  const responseTimeMs = Number.isFinite(startedMs) ? Math.max(0, nowMs - startedMs) : 0;
  const timeLimitMs = Number(question.time_limit || 20) * 1000;

  if (responseTimeMs > timeLimitMs + GRACE_BUFFER_MS) {
    return ctx.error("Time is up for this question", 400);
  }

  const isCorrect = Number(selected_option) === Number(question.correct_option);
  let pointsEarned = 0;

  if (isCorrect) {
    const clampedRatio = Math.min(1, Math.max(0, responseTimeMs / Math.max(1, timeLimitMs)));
    const maxPoints = Number(question.max_points || 1000);
    // Kahoot-style scoring: instant answer = 100% max_points, at deadline = 50% max_points
    pointsEarned = Math.round(maxPoints * (1 - clampedRatio / 2));
  }

  const newTotalScore = Number(participant.score || 0) + pointsEarned;

  const answerRecord = ctx.db.transaction((tx) => {
    const created = tx.table("answers").create({
      quiz_id,
      question_id,
      participant_id,
      selected_option: Number(selected_option),
      is_correct: isCorrect,
      response_time_ms: responseTimeMs,
      points_earned: pointsEarned,
    });

    tx.table("participants").update(participant.id, {
      score: newTotalScore,
    });

    return created;
  });

  return ctx.json(
    {
      answer_id: answerRecord.id,
      is_correct: isCorrect,
      points_earned: pointsEarned,
      response_time_ms: responseTimeMs,
      total_score: newTotalScore,
    },
    201
  );
}
