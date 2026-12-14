const ACTIVE_SESSION_KEY = 'quislive_active_session'

function playerKey(quizId) {
  return `quislive_player_${quizId}`
}

export function savePlayerSession(quiz, participant) {
  const session = {
    quiz_id: quiz.id,
    quiz_code: quiz.code,
    quiz_title: quiz.title,
    participant_id: participant.id,
    player_token: participant.player_token,
    nickname: participant.nickname,
    score: participant.score || 0,
  }
  localStorage.setItem(playerKey(quiz.id), JSON.stringify(session))
  localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session))
  return session
}

export function getPlayerSession(quizId) {
  const raw = localStorage.getItem(playerKey(quizId))
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function getActivePlayerSession() {
  const raw = localStorage.getItem(ACTIVE_SESSION_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function clearPlayerSession(quizId) {
  if (quizId) {
    localStorage.removeItem(playerKey(quizId))
  }
  const active = getActivePlayerSession()
  if (!quizId || active?.quiz_id === quizId) {
    localStorage.removeItem(ACTIVE_SESSION_KEY)
  }
}
