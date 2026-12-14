export const config = {
  methods: ["POST"],
  rule: '@request.auth.id != ""',
  timeoutMs: 10000,
  description: "Update quiz join code and optionally clear previous participants/answers",
};

/**
 * @param {import('./padibase').PadiRequest} req
 * @param {import('./padibase').PadiContext} ctx
 */
export default function handler(req, ctx) {
  const { quiz_id, code: rawCode, clear_previous_participants = false } = req.body || {};

  if (!quiz_id) return ctx.error("quiz_id is required", 400);

  const code = typeof rawCode === "string" ? rawCode.trim().toUpperCase() : "";
  if (!code || !/^[A-Z0-9]{4,12}$/.test(code)) {
    return ctx.error("Join code must be 4-12 alphanumeric characters", 400);
  }

  const quizzes = ctx.table("quizzes");
  const quiz = quizzes.getOne(quiz_id);
  if (!quiz) return ctx.error("Quiz not found", 404);

  if (quiz.host_id !== ctx.auth.id && !ctx.auth.isAdmin) {
    return ctx.error("Only the quiz host can update this quiz code", 403);
  }

  const conflict = ctx.db.queryOne(
    "SELECT id FROM quizzes WHERE UPPER(code) = ? AND id != ?",
    [code, quiz.id]
  );
  if (conflict) {
    return ctx.error("This join code is already used by another quiz", 409);
  }

  const result = ctx.db.transaction((tx) => {
    const updatedQuiz = tx.table("quizzes").update(quiz.id, { code });

    let cleared = false;
    if (clear_previous_participants) {
      tx.execute("DELETE FROM answers WHERE quiz_id = ?", [quiz.id]);
      tx.execute("DELETE FROM participants WHERE quiz_id = ?", [quiz.id]);
      cleared = true;
    }

    const countRow = tx.queryOne(
      "SELECT COUNT(*) AS total FROM participants WHERE quiz_id = ?",
      [quiz.id]
    );

    return {
      quiz: updatedQuiz,
      cleared_participants: cleared,
      remaining_participants: Number(countRow?.total || 0),
    };
  });

  return ctx.json(result);
}
