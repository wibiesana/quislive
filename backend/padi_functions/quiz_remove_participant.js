export const config = {
  methods: ["POST"],
  rule: '@request.auth.id != ""',
  timeoutMs: 10000,
  description: "Allow quiz host or admin to remove a single participant and their answers",
};

/**
 * @param {import('./padibase').PadiRequest} req
 * @param {import('./padibase').PadiContext} ctx
 */
export default function handler(req, ctx) {
  const { quiz_id, participant_id } = req.body || {};

  if (!quiz_id || !participant_id) {
    return ctx.error("quiz_id and participant_id are required", 400);
  }

  const quiz = ctx.table("quizzes").getOne(quiz_id);
  if (!quiz) return ctx.error("Quiz not found", 404);

  if (quiz.host_id !== ctx.auth.id && !ctx.auth.isAdmin) {
    return ctx.error("Only the quiz host can remove participants", 403);
  }

  const participant = ctx.db.queryOne(
    "SELECT id, quiz_id, nickname FROM participants WHERE id = ?",
    [participant_id]
  );
  if (!participant || participant.quiz_id !== quiz_id) {
    return ctx.error("Participant not found in this quiz", 404);
  }

  ctx.db.transaction((tx) => {
    tx.execute("DELETE FROM answers WHERE participant_id = ?", [participant.id]);
    tx.table("participants").delete(participant.id);
  });

  return ctx.json({ removed: true, participant_id: participant.id });
}
