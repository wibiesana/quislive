<script setup>
import { ref, computed, onMounted, onUnmounted, getCurrentInstance } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import padi, { unwrapItem, unwrapItems, extractErrorMessage } from '@/lib/padi'
import { getPlayerSession, clearPlayerSession } from '@/lib/playerSession'
import { sanitizeQuestionHtml } from '@/lib/sanitizeHtml'
import { showInterstitialAd } from '@/lib/admob'

const route = useRoute()
const router = useRouter()
const app = getCurrentInstance()
const quizId = route.params.quizId

const player = ref(null)
const quiz = ref(null)
const currentQuestion = ref(null)
const totalQuestions = ref(0)
const leaderboard = ref([])
const loading = ref(true)
const submitting = ref(false)
const leaving = ref(false)
const answeredQuestionId = ref('')
const lastAnswerResult = ref(null)
const remainingSeconds = ref(0)

let unsubQuiz = null
let unsubParticipants = null
let unsubResync = null
let timerHandle = null
let shownFinishAd = false

function extractRelationId(val) {
  if (!val) return ''
  return typeof val === 'object' ? String(val.id || '') : String(val)
}

function matchesQuiz(record) {
  if (!record) return true
  const qid = extractRelationId(record.quiz_id)
  return !qid || qid === quizId
}

const optionColors = ['is-danger', 'is-info', 'is-warning', 'is-success']
const optionIcons = ['triangle', 'cards-diamond', 'circle', 'square']
const optionLabels = ['A', 'B', 'C', 'D']

const hasAnsweredCurrent = computed(
  () => Boolean(currentQuestion.value?.id && answeredQuestionId.value === currentQuestion.value.id)
)

function participantAvatar(p) {
  return p?.user?.avatar || p?.user_id?.avatar || ''
}

function startCountdown() {
  stopCountdown()
  if (!quiz.value || quiz.value.status !== 'active' || !currentQuestion.value) {
    remainingSeconds.value = 0
    return
  }
  const updateTimer = () => {
    const startMs = Date.parse(quiz.value.question_started_at)
    const limitSec = Number(currentQuestion.value.time_limit || 20)
    const elapsed = Number.isFinite(startMs) ? (Date.now() - startMs) / 1000 : 0
    remainingSeconds.value = Math.max(0, Math.ceil(limitSec - elapsed))
  }
  updateTimer()
  timerHandle = setInterval(updateTimer, 250)
}

function stopCountdown() {
  if (timerHandle) {
    clearInterval(timerHandle)
    timerHandle = null
  }
}

async function fetchState() {
  const pid = player.value?.participant_id || ''
  const res = await padi.get(
    `/api/fn/quiz_question?quiz_id=${quizId}&participant_id=${encodeURIComponent(pid)}`
  )
  const payload = unwrapItem(res)
  const prevQid = currentQuestion.value?.id
  quiz.value = payload.quiz
  currentQuestion.value = payload.question
  totalQuestions.value = payload.total_questions || 0

  if (payload.my_answer && payload.question?.id) {
    answeredQuestionId.value = payload.question.id
    lastAnswerResult.value = {
      ...payload.my_answer,
      total_score: player.value?.score || 0,
    }
  } else if (payload.question?.id && payload.question.id !== prevQid) {
    answeredQuestionId.value = ''
    lastAnswerResult.value = null
  }
  if (payload.quiz?.status === 'finished' && !shownFinishAd) {
    shownFinishAd = true
    showInterstitialAd()
  }
  startCountdown()
}

function confirmLeaveQuiz() {
  app?.proxy?.$buefy?.dialog.confirm({
    title: 'Leave Quiz',
    message: 'Are you sure you want to leave/cancel this quiz session? Your score and answers will be removed.',
    confirmText: 'Yes, Leave',
    cancelText: 'Cancel',
    type: 'is-danger',
    onConfirm: async () => {
      leaving.value = true
      try {
        await padi.post('/api/fn/quiz_leave', {
          quiz_id: quizId,
          participant_id: player.value.participant_id,
          player_token: player.value.player_token,
        })
      } catch {
        // Ignore if already removed
      } finally {
        clearPlayerSession(quizId)
        leaving.value = false
        app?.proxy?.$buefy?.toast.open({
          message: 'You have left the quiz',
          type: 'is-info',
        })
        router.replace({ name: 'home' })
      }
    },
  })
}

async function fetchLeaderboard() {
  const res = await padi.table('participants').getFullList({
    filter: `quiz_id='${quizId}'`,
    sort: '-score',
  })
  leaderboard.value = unwrapItems(res)
  const me = leaderboard.value.find((p) => p.id === player.value?.participant_id)
  if (me && player.value) {
    player.value.score = me.score || 0
  } else if (player.value && !loading.value) {
    clearPlayerSession(quizId)
    app?.proxy?.$buefy?.toast.open({
      message: 'Quiz session was reset or you were removed. Please rejoin.',
      type: 'is-warning',
    })
    router.replace({ name: 'home' })
  }
}

async function submitAnswer(optionIndex) {
  if (!player.value || !currentQuestion.value || hasAnsweredCurrent.value || submitting.value) {
    return
  }
  submitting.value = true
  try {
    const res = await padi.post('/api/fn/submit_answer', {
      quiz_id: quizId,
      question_id: currentQuestion.value.id,
      participant_id: player.value.participant_id,
      player_token: player.value.player_token,
      selected_option: optionIndex,
    })
    const result = unwrapItem(res)
    answeredQuestionId.value = currentQuestion.value.id
    lastAnswerResult.value = result
    player.value.score = result.total_score
    await fetchLeaderboard()
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to submit answer'),
      type: 'is-danger',
    })
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  const saved = getPlayerSession(quizId)
  if (!saved) {
    app?.proxy?.$buefy?.toast.open({
      message: 'Please join a quiz using a code first',
      type: 'is-warning',
    })
    router.replace({ name: 'home' })
    return
  }
  player.value = saved

  loading.value = true
  try {
    await padi.table('participants').getOne(saved.participant_id)
    await Promise.all([fetchState(), fetchLeaderboard()])

    unsubQuiz = padi.table('quizzes').subscribe(quizId, () => {
      fetchState()
      fetchLeaderboard()
    })
    unsubParticipants = padi.table('participants').subscribe('*', (e) => {
      if (matchesQuiz(e?.record)) {
        fetchLeaderboard()
      }
    })
    unsubResync = padi.realtime.onResync(() => {
      fetchState()
      fetchLeaderboard()
    })
  } catch (err) {
    if (err?.status === 404) {
      clearPlayerSession(quizId)
      app?.proxy?.$buefy?.toast.open({
        message: 'Participant session not found. Please rejoin.',
        type: 'is-warning',
      })
      router.replace({ name: 'home' })
      return
    }
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to load quiz session'),
      type: 'is-danger',
    })
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  stopCountdown()
  if (unsubQuiz) unsubQuiz()
  if (unsubParticipants) unsubParticipants()
  if (unsubResync) unsubResync()
})
</script>

<template>
  <div class="columns is-centered">
    <div class="column is-12">
      <b-loading :is-full-page="false" v-model="loading" />

      <div v-if="player && quiz" class="box py-3 px-4 mb-4">
        <div class="level is-mobile">
          <div class="level-left">
            <div>
              <strong>{{ quiz.title }}</strong>
              <span class="tag is-light ml-2">{{ player.nickname }}</span>
            </div>
          </div>
          <div class="level-right">
            <span class="tag is-primary is-medium has-text-weight-bold mr-2">
              Score: {{ player.score || 0 }}
            </span>
            <b-button
              v-if="quiz.status !== 'finished'"
              type="is-danger"
              outlined
              size="is-small"
              icon-left="exit-to-app"
              :loading="leaving"
              @click="confirmLeaveQuiz"
            >
              Leave
            </b-button>
          </div>
        </div>
      </div>

      <!-- WAITING LOBBY -->
      <div v-if="quiz?.status === 'waiting'" class="box has-text-centered p-6">
        <div class="player-pulse-badge mb-3">
          <b-icon icon="gamepad-variant" size="is-large" type="is-white" />
        </div>
        <h2 class="title is-3 mt-3 mb-2">You're in!</h2>
        <p class="is-size-6 has-text-grey">Waiting for the Host to start the quiz...</p>

        <transition-group name="chip-pop" tag="div" class="tags is-centered mt-4">
          <span
            v-for="p in leaderboard"
            :key="p.id"
            class="tag is-medium is-primary is-light is-inline-flex is-align-items-center"
          >
            <img
              v-if="participantAvatar(p)"
              :src="participantAvatar(p)"
              :alt="p.nickname"
              class="mr-2"
              style="width: 20px; height: 20px; border-radius: 50%; object-fit: cover"
            />
            {{ p.nickname }}
          </span>
        </transition-group>
      </div>

      <!-- INTERMISSION RANKING DRIVEN BY HOST REALTIME -->
      <div
        v-else-if="quiz?.status === 'leaderboard'"
        class="box p-5"
      >
        <div class="has-text-centered mb-4">
          <b-icon icon="podium-gold" size="is-large" type="is-warning" />
          <h2 class="title is-3 mt-2 mb-1">Time's Up!</h2>
          <p class="is-size-6 has-text-grey">
            Current standings &bull; Waiting for next question...
          </p>
        </div>

        <b-message
          v-if="hasAnsweredCurrent && lastAnswerResult"
          :type="lastAnswerResult.is_correct ? 'is-success' : 'is-danger'"
          has-icon
          class="mb-4"
        >
          <p class="is-size-6 has-text-weight-bold">
            {{ lastAnswerResult.is_correct ? 'Correct Answer!' : 'Incorrect Answer' }}
            (+{{ lastAnswerResult.points_earned }} pts)
          </p>
        </b-message>

        <div
          v-for="(p, idx) in leaderboard.slice(0, 10)"
          :key="p.id"
          class="level is-mobile box py-3 px-4 mb-2"
          :class="
            p.id === player?.participant_id
              ? 'has-background-primary-light'
              : 'has-background-light'
          "
        >
          <div class="level-left">
            <span class="tag is-primary is-medium mr-3">#{{ idx + 1 }}</span>
            <strong class="is-size-5">{{ p.nickname }}</strong>
          </div>
          <div class="level-right">
            <span class="tag is-dark is-medium">{{ p.score || 0 }} pts</span>
          </div>
        </div>
      </div>

      <!-- ACTIVE QUESTION -->
      <div v-else-if="quiz?.status === 'active' && currentQuestion" class="box p-5">
        <div class="level is-mobile mb-2">
          <div class="level-left">
            <span class="tag is-dark is-medium">
              Question {{ Number(quiz.current_question_index) + 1 }} / {{ totalQuestions }}
            </span>
          </div>
          <div class="level-right">
            <span
              class="tag is-medium"
              :class="remainingSeconds <= 5 ? 'is-danger' : 'is-warning'"
            >
              {{ remainingSeconds }}s
            </span>
          </div>
        </div>

        <b-progress
          :value="remainingSeconds"
          :max="Number(currentQuestion.time_limit || 20)"
          :type="remainingSeconds <= 5 ? 'is-danger' : 'is-primary'"
        />

        <div
          class="content is-medium has-text-centered my-5"
          v-html="sanitizeQuestionHtml(currentQuestion.question_text)"
        />

        <b-message
          v-if="hasAnsweredCurrent && lastAnswerResult"
          :type="lastAnswerResult.is_correct ? 'is-success' : 'is-danger'"
          has-icon
          class="mb-4"
        >
          <p class="is-size-5 has-text-weight-bold">
            {{ lastAnswerResult.is_correct ? 'Correct Answer!' : 'Incorrect Answer' }}
          </p>
          <p>
            Points earned: <strong>+{{ lastAnswerResult.points_earned }}</strong>
            ({{ lastAnswerResult.response_time_ms }} ms) &bull; Total Score:
            <strong>{{ lastAnswerResult.total_score }}</strong>
          </p>
        </b-message>

        <div class="columns is-multiline mt-2">
          <div
            v-for="(opt, idx) in currentQuestion.options"
            :key="idx"
            class="column is-6"
          >
            <b-button
              :type="optionColors[idx % 4]"
              size="is-large"
              expanded
              :icon-left="optionIcons[idx % 4]"
              class="answer-btn"
              :disabled="hasAnsweredCurrent || remainingSeconds === 0 || submitting"
              @click="submitAnswer(idx)"
            >
              <span>{{ opt }}</span>
            </b-button>
          </div>
        </div>
      </div>

      <!-- FINISHED LEADERBOARD -->
      <div v-else-if="quiz?.status === 'finished'" class="box p-5">
        <div class="has-text-centered mb-5">
          <b-icon icon="trophy" size="is-large" type="is-warning" />
          <h2 class="title is-3 mt-2">Quiz Finished!</h2>
          <p class="is-size-6 has-text-grey">Final Leaderboard</p>
        </div>

        <div
          v-for="(p, idx) in leaderboard"
          :key="p.id"
          class="level is-mobile box py-3 px-4 mb-2"
          :class="p.id === player?.participant_id ? 'has-background-primary-light' : 'has-background-light'"
        >
          <div class="level-left">
            <span class="tag is-primary is-medium mr-3">#{{ idx + 1 }}</span>
            <strong class="is-size-5">{{ p.nickname }}</strong>
          </div>
          <div class="level-right">
            <span class="tag is-dark is-medium">{{ p.score || 0 }} pts</span>
          </div>
        </div>

        <div class="has-text-centered mt-5">
          <b-button tag="router-link" :to="{ name: 'home' }" type="is-primary">
            Join Another Quiz
          </b-button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.answer-btn {
  min-height: 92px;
  white-space: normal;
  height: auto;
  padding: 1.1rem 1.25rem;
  border-radius: 14px;
  font-size: 1.1rem;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.1);
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.answer-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 10px 20px rgba(0, 0, 0, 0.15);
}

.player-pulse-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: linear-gradient(135deg, #6d28d9, #8b5cf6);
  animation: pulseBadge 2s infinite;
}

.chip-pop-enter-active {
  animation: chipIn 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
}

@keyframes pulseBadge {
  0% { box-shadow: 0 0 0 0 rgba(124, 58, 237, 0.5); }
  70% { box-shadow: 0 0 0 16px rgba(124, 58, 237, 0); }
  100% { box-shadow: 0 0 0 0 rgba(124, 58, 237, 0); }
}

@keyframes chipIn {
  0% { opacity: 0; transform: scale(0.5); }
  100% { opacity: 1; transform: scale(1); }
}
</style>
