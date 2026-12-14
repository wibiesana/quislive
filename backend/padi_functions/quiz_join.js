export const config = {
  methods: ["POST"],
  rule: "public",
  timeoutMs: 10000,
  description: "Join a live quiz session using the shared join code and a nickname",
};

/**
 * @param {import('./padibase').PadiRequest} req
 * @param {import('./padibase').PadiContext} ctx
 */
export default function handler(req, ctx) {
  const rawCode = req.body?.code;
  const rawNickname = req.body?.nickname;

  const code = typeof rawCode === "string" ? rawCode.trim().toUpperCase() : "";
  const nickname = typeof rawNickname === "string" ? rawNickname.trim() : "";

  if (!code) return ctx.error("code is required", 400);
  if (!nickname) return ctx.error("nickname is required", 400);
  if (nickname.length > 40) return ctx.error("nickname must be at most 40 characters", 400);

  const quiz = ctx.db.queryOne(
    "SELECT id, title, description, code, status, current_question_index, current_question_id FROM quizzes WHERE UPPER(code) = ?",
    [code]
  );
  if (!quiz) return ctx.error("Quiz not found for this code", 404);

  if (quiz.status === "draft") {
    return ctx.error("Quiz lobby is not open yet", 400);
  }
  if (quiz.status === "finished") {
    return ctx.error("Quiz has already finished", 400);
  }

  const duplicate = ctx.db.queryOne(
    "SELECT id FROM participants WHERE quiz_id = ? AND LOWER(nickname) = LOWER(?)",
    [quiz.id, nickname]
  );
  if (duplicate) {
    return ctx.error("Nickname is already taken in this quiz", 409);
  }

  const playerToken = ctx.crypto.uuid();
  const participantData = {
    quiz_id: quiz.id,
    nickname,
    player_token: playerToken,
    score: 0,
  };
  if (ctx.auth?.id) {
    participantData.user_id = ctx.auth.id;
  }

  const participant = ctx.table("participants").create(participantData);

  return ctx.json(
    {
      participant: {
        id: participant.id,
        quiz_id: participant.quiz_id,
        nickname: participant.nickname,
        score: participant.score || 0,
        player_token: playerToken,
      },
      quiz,
    },
    201
  );
}
