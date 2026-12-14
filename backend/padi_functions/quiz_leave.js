export const config = {
  methods: ["POST"],
  rule: "public",
  timeoutMs: 10000,
  description: "Allow a participant to leave/cancel a quiz session using player_token",
};

/**
 * @param {import('./padibase').PadiRequest} req
 * @param {import('./padibase').PadiContext} ctx
 */
export default function handler(req, ctx) {
  const { quiz_id, participant_id, player_token } = req.body || {};

  if (!quiz_id || !participant_id || !player_token) {
    return ctx.error("quiz_id, participant_id, and player_token are required", 400);
  }

  const participant = ctx.db.queryOne(
    "SELECT id, quiz_id, player_token FROM participants WHERE id = ?",
    [participant_id]
  );

  if (!participant || participant.quiz_id !== quiz_id) {
    return ctx.json({ left: true, already_removed: true });
  }

  if (participant.player_token !== player_token) {
    return ctx.error("Invalid player_token", 403);
  }

  ctx.db.transaction((tx) => {
    tx.execute("DELETE FROM answers WHERE participant_id = ?", [participant.id]);
    tx.table("participants").delete(participant.id);
  });

  return ctx.json({ left: true, participant_id: participant.id });
}
