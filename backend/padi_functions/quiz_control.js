export const config = {
  methods: ["POST"],
  rule: '@request.auth.id != ""',
  timeoutMs: 10000,
  description: "Host controls to open lobby, start quiz, advance to next question, or finish quiz",
};

function finishQuizAndClearAnswers(ctx, quizId, extraFields = {}) {
  return ctx.db.transaction((tx) => {
    tx.execute("DELETE FROM answers WHERE quiz_id = ?", [quizId]);
    return tx.table("quizzes").update(quizId, {
      status: "finished",
      current_question_id: "",
      question_started_at: "",
      ...extraFields,
    });
  });
}

/**
 * @param {import('./padibase').PadiRequest} req
 * @param {import('./padibase').PadiContext} ctx
 */
export default function handler(req, ctx) {
  const { quiz_id, action } = req.body || {};

  if (!quiz_id) return ctx.error("quiz_id is required", 400);
  if (!["open_lobby", "start", "show_ranking", "next", "finish", "restart"].includes(action)) {
    return ctx.error(
      "action must be one of: open_lobby, start, show_ranking, next, finish, restart",
      400
    );
  }

  const quizzes = ctx.table("quizzes");
  const quiz = quizzes.getOne(quiz_id);
  if (!quiz) return ctx.error("Quiz not found", 404);

  if (quiz.host_id !== ctx.auth.id && !ctx.auth.isAdmin) {
    return ctx.error("Only the quiz host can control this quiz", 403);
  }

  const questions = ctx.db.query(
    "SELECT id, order_index, question_text, options, time_limit, max_points FROM questions WHERE quiz_id = ? ORDER BY order_index ASC",
    [quiz.id]
  );

  if (action === "restart") {
    const updated = ctx.db.transaction((tx) => {
      tx.execute("DELETE FROM answers WHERE quiz_id = ?", [quiz.id]);
      tx.execute("DELETE FROM participants WHERE quiz_id = ?", [quiz.id]);
      return tx.table("quizzes").update(quiz.id, {
        status: "waiting",
        current_question_index: -1,
        current_question_id: "",
        question_started_at: "",
      });
    });
    return ctx.json({ quiz: updated, current_question: null, total_questions: questions.length });
  }

  if (action === "open_lobby") {
    const updated = quizzes.update(quiz.id, {
      status: "waiting",
      current_question_index: -1,
      current_question_id: "",
      question_started_at: "",
    });
    return ctx.json({ quiz: updated, current_question: null, total_questions: questions.length });
  }

  if (action === "start") {
    if (questions.length === 0) {
      return ctx.error("Cannot start a quiz with no questions", 400);
    }
    const firstQuestion = questions[0];
    const startedAt = new Date().toISOString();
    const updated = quizzes.update(quiz.id, {
      status: "active",
      current_question_index: 0,
      current_question_id: firstQuestion.id,
      question_started_at: startedAt,
    });
    return ctx.json({
      quiz: updated,
      current_question: firstQuestion,
      total_questions: questions.length,
    });
  }

  if (action === "show_ranking") {
    if (quiz.status !== "active") {
      return ctx.error("Quiz must be active to show ranking", 400);
    }
    const updated = quizzes.update(quiz.id, {
      status: "leaderboard",
    });
    return ctx.json({
      quiz: updated,
      current_question: null,
      total_questions: questions.length,
    });
  }

  if (action === "next") {
    if (quiz.status !== "active" && quiz.status !== "leaderboard") {
      return ctx.error("Quiz must be active or in leaderboard to advance", 400);
    }
    const nextIdx = Number(quiz.current_question_index ?? -1) + 1;
    if (nextIdx >= questions.length) {
      const updated = finishQuizAndClearAnswers(ctx, quiz.id, {
        current_question_index: questions.length,
      });
      return ctx.json({
        quiz: updated,
        current_question: null,
        total_questions: questions.length,
      });
    }

    const nextQuestion = questions[nextIdx];
    const startedAt = new Date().toISOString();
    const updated = quizzes.update(quiz.id, {
      status: "active",
      current_question_index: nextIdx,
      current_question_id: nextQuestion.id,
      question_started_at: startedAt,
    });
    return ctx.json({
      quiz: updated,
      current_question: nextQuestion,
      total_questions: questions.length,
    });
  }

  // action === "finish"
  const updated = finishQuizAndClearAnswers(ctx, quiz.id);
  return ctx.json({ quiz: updated, current_question: null, total_questions: questions.length });
}
