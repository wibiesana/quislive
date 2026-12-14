export const config = {
  methods: ["GET"],
  rule: "public",
  timeoutMs: 10000,
  description: "Fetch active question for a live quiz without exposing correct_option",
};

/**
 * @param {import('./padibase').PadiRequest} req
 * @param {import('./padibase').PadiContext} ctx
 */
export default function handler(req, ctx) {
  const quizId = req.query?.quiz_id;
  const code = req.query?.code ? String(req.query.code).trim().toUpperCase() : "";
  const participantId = req.query?.participant_id || "";

  if (!quizId && !code) {
    return ctx.error("quiz_id or code query parameter is required", 400);
  }

  const quiz = quizId
    ? ctx.db.queryOne(
        "SELECT id, title, description, code, status, current_question_index, current_question_id, question_started_at FROM quizzes WHERE id = ?",
        [quizId]
      )
    : ctx.db.queryOne(
        "SELECT id, title, description, code, status, current_question_index, current_question_id, question_started_at FROM quizzes WHERE UPPER(code) = ?",
        [code]
      );

  if (!quiz) return ctx.error("Quiz not found", 404);

  const countRow = ctx.db.queryOne("SELECT COUNT(*) AS total FROM questions WHERE quiz_id = ?", [quiz.id]);
  const totalQuestions = Number(countRow?.total || 0);

  let question = null;
  if (quiz.status === "active" && quiz.current_question_id) {
    question = ctx.db.queryOne(
      "SELECT id, quiz_id, order_index, question_text, options, time_limit, max_points FROM questions WHERE id = ? AND quiz_id = ?",
      [quiz.current_question_id, quiz.id]
    );
    if (question && typeof question.options === "string") {
      try {
        question.options = JSON.parse(question.options);
      } catch (_) {}
    }
  }

  let myAnswer = null;
  if (question && participantId) {
    myAnswer = ctx.db.queryOne(
      "SELECT id, selected_option, is_correct, response_time_ms, points_earned FROM answers WHERE participant_id = ? AND question_id = ?",
      [participantId, question.id]
    );
  }

  return ctx.json({
    quiz,
    total_questions: totalQuestions,
    server_time: new Date().toISOString(),
    question,
    my_answer: myAnswer,
  });
}
