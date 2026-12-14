<script setup>
import { ref, computed, onMounted, onUnmounted, getCurrentInstance } from 'vue'
import { useRoute } from 'vue-router'
import padi, { unwrapItem, unwrapItems, extractErrorMessage } from '@/lib/padi'
import { sanitizeQuestionHtml } from '@/lib/sanitizeHtml'
import EditJoinCodeModal from '@/components/EditJoinCodeModal.vue'

const route = useRoute()
const app = getCurrentInstance()
const quizId = route.params.id

const quiz = ref(null)
const currentQuestion = ref(null)
const totalQuestions = ref(0)
const participants = ref([])
const answerCount = ref(0)
const loading = ref(true)
const controlling = ref(false)
const remainingSeconds = ref(0)
const autoAdvance = ref(true)
const showEditCodeModal = ref(false)
const rankingCountdown = ref(0)
let autoAdvancedQuestionId = ''
let rankingTimerHandle = null

function onCodeUpdated(payload) {
  if (payload?.quiz) {
    quiz.value = payload.quiz
  }
  if (payload?.cleared_participants) {
    participants.value = []
    answerCount.value = 0
  }
}

let unsubParticipants = null
let unsubAnswers = null
let unsubResync = null
let timerHandle = null

function extractRelationId(val) {
  if (!val) return ''
  return typeof val === 'object' ? String(val.id || '') : String(val)
}

function matchesQuiz(record) {
  if (!record) return true
  const qid = extractRelationId(record.quiz_id)
  return !qid || qid === quizId
}

const sortedParticipants = computed(() =>
  [...participants.value].sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
)

const topThree = computed(() => sortedParticipants.value.slice(0, 3))

const chipPalette = [
  '#ef4444',
  '#3b82f6',
  '#f59e0b',
  '#10b981',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
]

function chipColor(name) {
  const str = String(name || 'P')
  let sum = 0
  for (let i = 0; i < str.length; i++) sum += str.charCodeAt(i)
  return chipPalette[sum % chipPalette.length]
}

function participantAvatar(p) {
  return p?.user?.avatar || p?.user_id?.avatar || ''
}

const optionThemes = [
  { colorClass: 'opt-red', icon: 'triangle' },
  { colorClass: 'opt-blue', icon: 'cards-diamond' },
  { colorClass: 'opt-yellow', icon: 'circle' },
  { colorClass: 'opt-green', icon: 'square' },
]

function removeParticipant(p) {
  if (!quiz.value || !p?.id) return
  app?.proxy?.$buefy?.dialog.confirm({
    title: 'Remove Participant',
    message: `Remove participant <b>${p.nickname}</b> from this quiz?`,
    confirmText: 'Remove',
    cancelText: 'Cancel',
    type: 'is-danger',
    onConfirm: async () => {
      try {
        await padi.post('/api/fn/quiz_remove_participant', {
          quiz_id: quiz.value.id,
          participant_id: p.id,
        })
        participants.value = participants.value.filter((item) => item.id !== p.id)
        await fetchAnswerCount()
        app?.proxy?.$buefy?.toast.open({
          message: `Participant ${p.nickname} removed`,
          type: 'is-info',
        })
      } catch (err) {
        app?.proxy?.$buefy?.toast.open({
          message: extractErrorMessage(err, 'Failed to remove participant'),
          type: 'is-danger',
        })
      }
    },
  })
}

function clearAllParticipants() {
  if (!quiz.value || participants.value.length === 0) return
  app?.proxy?.$buefy?.dialog.confirm({
    title: 'Clear All Participants',
    message: `Remove all <b>${participants.value.length} participants</b> and their answer history from this quiz?`,
    confirmText: 'Yes, Clear All',
    cancelText: 'Cancel',
    type: 'is-danger',
    onConfirm: async () => {
      try {
        await padi.post('/api/fn/quiz_update_code', {
          quiz_id: quiz.value.id,
          code: quiz.value.code,
          clear_previous_participants: true,
        })
        participants.value = []
        answerCount.value = 0
        app?.proxy?.$buefy?.toast.open({
          message: 'All previous participants cleared',
          type: 'is-info',
        })
      } catch (err) {
        app?.proxy?.$buefy?.toast.open({
          message: extractErrorMessage(err, 'Failed to clear participants'),
          type: 'is-danger',
        })
      }
    },
  })
}

function stopRankingCountdown() {
  if (rankingTimerHandle) {
    clearInterval(rankingTimerHandle)
    rankingTimerHandle = null
  }
}

async function startIntermissionRanking() {
  stopCountdown()
  await sendControl('show_ranking')
  rankingCountdown.value = 5

  stopRankingCountdown()
  rankingTimerHandle = setInterval(() => {
    rankingCountdown.value = Math.max(0, rankingCountdown.value - 1)
    if (rankingCountdown.value === 0) {
      stopRankingCountdown()
      sendControl('next')
    }
  }, 1000)
}

function skipIntermission() {
  stopRankingCountdown()
  sendControl('next')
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
    const left = Math.max(0, Math.ceil(limitSec - elapsed))
    remainingSeconds.value = left

    if (
      left === 0 &&
      autoAdvance.value &&
      !controlling.value &&
      quiz.value?.status === 'active' &&
      currentQuestion.value?.id &&
      autoAdvancedQuestionId !== currentQuestion.value.id
    ) {
      autoAdvancedQuestionId = currentQuestion.value.id
      startIntermissionRanking()
    }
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

async function fetchParticipants() {
  const res = await padi.table('participants').getFullList({
    filter: `quiz_id='${quizId}'`,
    sort: '-score',
  })
  participants.value = unwrapItems(res)
}

async function fetchActiveState() {
  const res = await padi.get(`/api/fn/quiz_question?quiz_id=${quizId}`)
  const payload = unwrapItem(res)
  quiz.value = payload.quiz
  currentQuestion.value = payload.question
  totalQuestions.value = payload.total_questions || 0
  startCountdown()
}

async function fetchAnswerCount() {
  if (!quiz.value?.current_question_id) {
    answerCount.value = 0
    return
  }
  const res = await padi.table('answers').getFullList({
    filter: `quiz_id='${quizId}' && question_id='${quiz.value.current_question_id}'`,
  })
  answerCount.value = unwrapItems(res).length
}

async function sendControl(action) {
  controlling.value = true
  try {
    const res = await padi.post('/api/fn/quiz_control', {
      quiz_id: quizId,
      action,
    })
    const payload = unwrapItem(res)
    quiz.value = payload.quiz
    currentQuestion.value = payload.current_question
    totalQuestions.value = payload.total_questions || totalQuestions.value
    answerCount.value = 0
    if (action === 'restart') {
      participants.value = []
      autoAdvancedQuestionId = ''
    } else {
      await fetchParticipants()
    }
    startCountdown()
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to run quiz control'),
      type: 'is-danger',
    })
  } finally {
    controlling.value = false
  }
}

function confirmRestartQuiz() {
  app?.proxy?.$buefy?.dialog.confirm({
    title: 'Start Fresh',
    message:
      'Start a fresh quiz session? All previous participants &amp; scores will be cleared (0 participants) and players will need to rejoin.',
    confirmText: 'Yes, Start Fresh',
    cancelText: 'Cancel',
    type: 'is-warning',
    onConfirm: () => sendControl('restart'),
  })
}

onMounted(async () => {
  loading.value = true
  try {
    await Promise.all([fetchActiveState(), fetchParticipants()])
    await fetchAnswerCount()

    unsubParticipants = padi.table('participants').subscribe('*', (e) => {
      if (matchesQuiz(e?.record)) {
        fetchParticipants()
      }
    })
    unsubAnswers = padi.table('answers').subscribe('*', (e) => {
      const qid = extractRelationId(e?.record?.question_id)
      const currentQid = String(quiz.value?.current_question_id || '')
      if (matchesQuiz(e?.record) && (!qid || qid === currentQid)) {
        fetchAnswerCount()
        fetchParticipants()
      }
    })
    unsubResync = padi.realtime.onResync(() => {
      fetchActiveState()
      fetchParticipants()
      fetchAnswerCount()
    })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to load Live Room'),
      type: 'is-danger',
    })
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  stopCountdown()
  stopRankingCountdown()
  if (unsubParticipants) unsubParticipants()
  if (unsubAnswers) unsubAnswers()
  if (unsubResync) unsubResync()
})
</script>

<template>
  <div>
    <b-loading :is-full-page="false" v-model="loading" />

    <div v-if="quiz" class="box host-hero has-text-white p-5 mb-5">
      <div class="hero-shapes" aria-hidden="true">
        <span class="shape shape-1" />
        <span class="shape shape-2" />
        <span class="shape shape-3" />
      </div>
      <div class="level">
        <div class="level-left">
          <div>
            <p class="is-size-7 is-uppercase has-text-weight-semibold">Live Host Control</p>
            <h1 class="title is-2 has-text-white mb-2">{{ quiz.title }}</h1>
            <span class="tag is-light is-medium">Status: {{ quiz.status }}</span>
          </div>
        </div>
        <div class="level-right has-text-centered">
          <div class="box code-spotlight px-6 py-4">
            <p class="is-size-7 has-text-grey has-text-weight-bold">JOIN CODE</p>
            <p class="title is-1 has-text-primary mb-2 code-text">{{ quiz.code }}</p>
            <b-button
              size="is-small"
              type="is-light"
              icon-left="pencil"
              @click="showEditCodeModal = true"
            >
              Edit Code
            </b-button>
          </div>
        </div>
      </div>

      <div class="buttons mt-4">
        <b-button
          v-if="quiz.status === 'draft' || quiz.status === 'finished'"
          type="is-light"
          :loading="controlling"
          @click="sendControl('open_lobby')"
        >
          Open Lobby
        </b-button>
        <b-button
          v-if="quiz.status === 'waiting' || quiz.status === 'draft'"
          type="is-warning"
          size="is-medium"
          icon-left="play"
          :loading="controlling"
          @click="sendControl('start')"
        >
          Start Quiz
        </b-button>
        <b-button
          v-if="quiz.status === 'active' || quiz.status === 'leaderboard'"
          type="is-info"
          size="is-medium"
          icon-left="skip-next"
          :loading="controlling"
          @click="quiz.status === 'active' ? startIntermissionRanking() : skipIntermission()"
        >
          {{
            quiz.status === 'active'
              ? 'Show Ranking'
              : Number(quiz.current_question_index) + 1 >= totalQuestions
                ? 'Show Final Results'
                : 'Next Question'
          }}
        </b-button>
        <b-button
          v-if="quiz.status === 'active' || quiz.status === 'leaderboard' || quiz.status === 'waiting'"
          type="is-danger"
          outlined
          inverted
          :loading="controlling"
          @click="sendControl('finish')"
        >
          End Quiz
        </b-button>
        <b-button
          type="is-light"
          outlined
          icon-left="refresh"
          :loading="controlling"
          @click="confirmRestartQuiz"
        >
          Start Fresh
        </b-button>
        <b-switch v-model="autoAdvance" type="is-warning" class="ml-3 has-text-white">
          Auto-advance at 0s
        </b-switch>
      </div>
    </div>

    <div class="columns">
      <div
        :class="
          quiz?.status === 'active' || quiz?.status === 'leaderboard'
            ? 'column is-12'
            : 'column is-7'
        "
      >
        <div v-if="quiz?.status === 'waiting'" class="box lobby-stage has-text-centered py-6 px-5">
          <div class="lobby-pulse-icon mb-3">
            <b-icon icon="account-group" size="is-large" type="is-white" />
          </div>
          <h2 class="title is-3 mt-3 mb-2">Waiting for Players to Join...</h2>
          <p class="is-size-6 has-text-grey">
            Join with code <strong class="has-text-primary is-size-5">{{ quiz.code }}</strong>.
            Total joined: <strong>{{ sortedParticipants.length }}</strong> players.
          </p>

          <div v-if="sortedParticipants.length > 0" class="lobby-chips mt-5">
            <transition-group name="player-pop" tag="div" class="chips-wrap">
              <div
                v-for="(p, idx) in sortedParticipants"
                :key="p.id"
                class="player-chip"
                :style="{ animationDelay: `${(idx % 6) * 0.15}s` }"
              >
                <img
                  v-if="participantAvatar(p)"
                  :src="participantAvatar(p)"
                  :alt="p.nickname"
                  class="chip-avatar-img"
                />
                <span v-else class="chip-avatar" :style="{ background: chipColor(p.nickname) }">
                  {{ (p.nickname || '?').charAt(0).toUpperCase() }}
                </span>
                <span class="chip-name">{{ p.nickname }}</span>
              </div>
            </transition-group>
          </div>
          <div v-else class="has-text-grey-light is-size-6 mt-5">
            <b-icon icon="dots-horizontal" class="mr-1" />
            Joined players will appear here automatically
          </div>
        </div>

        <div v-else-if="quiz?.status === 'leaderboard'" class="box p-6 has-text-centered">
          <b-icon icon="podium-gold" size="is-large" type="is-warning" />
          <h2 class="title is-3 mt-2 mb-1">Time's Up! Current Standings</h2>
          <p class="is-size-6 has-text-grey mb-4">
            {{
              Number(quiz.current_question_index) + 1 >= totalQuestions
                ? 'Showing final results in'
                : 'Next question starts in'
            }}
            <span class="tag is-primary is-medium ml-1 has-text-weight-bold">
              {{ rankingCountdown }}s
            </span>
          </p>

          <div class="columns is-centered">
            <div class="column is-8">
              <div
                v-for="(p, idx) in sortedParticipants.slice(0, 8)"
                :key="p.id"
                class="level is-mobile box py-3 px-4 mb-2 has-background-light"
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
          </div>

          <b-button
            type="is-primary"
            size="is-medium"
            icon-left="skip-next"
            class="mt-4"
            @click="skipIntermission"
          >
            Continue Now
          </b-button>
        </div>

        <div v-else-if="quiz?.status === 'active' && currentQuestion" class="box p-6 fullscreen-question">
          <div class="level is-mobile mb-3">
            <div class="level-left">
              <span class="tag is-dark is-medium">
                Question {{ Number(quiz.current_question_index) + 1 }} / {{ totalQuestions }}
              </span>
            </div>
            <div class="level-right">
              <span class="tag is-info is-medium mr-2">
                Answered: {{ answerCount }} / {{ participants.length }}
              </span>
              <span
                class="tag is-medium has-text-weight-bold"
                :class="remainingSeconds <= 5 ? 'is-danger timer-urgent' : 'is-warning'"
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
            class="content is-medium mt-4"
            v-html="sanitizeQuestionHtml(currentQuestion.question_text)"
          />

          <div class="columns is-multiline mt-3">
            <div
              v-for="(opt, idx) in currentQuestion.options"
              :key="idx"
              class="column is-6"
            >
              <div class="host-option-card" :class="optionThemes[idx % 4].colorClass">
                <b-icon :icon="optionThemes[idx % 4].icon" class="mr-3" />
                <span>{{ opt }}</span>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="quiz?.status === 'finished'" class="box has-text-centered py-6 px-4">
          <b-icon icon="trophy" size="is-large" type="is-warning" class="trophy-bounce" />
          <h2 class="title is-3 mt-2 mb-1">Quiz Finished!</h2>
          <p class="is-size-6 has-text-grey">Winners Podium</p>

          <div v-if="topThree.length > 0" class="podium-stage mt-5">
            <div v-if="topThree[1]" class="podium-col podium-2">
              <div class="podium-name">{{ topThree[1].nickname }}</div>
              <div class="podium-pts">{{ topThree[1].score || 0 }} pts</div>
              <div class="podium-bar bar-2">#2</div>
            </div>
            <div v-if="topThree[0]" class="podium-col podium-1">
              <div class="podium-name">{{ topThree[0].nickname }}</div>
              <div class="podium-pts">{{ topThree[0].score || 0 }} pts</div>
              <div class="podium-bar bar-1">#1</div>
            </div>
            <div v-if="topThree[2]" class="podium-col podium-3">
              <div class="podium-name">{{ topThree[2].nickname }}</div>
              <div class="podium-pts">{{ topThree[2].score || 0 }} pts</div>
              <div class="podium-bar bar-3">#3</div>
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="quiz?.status !== 'active' && quiz?.status !== 'leaderboard'"
        class="column is-5"
      >
        <div class="box">
          <div class="level is-mobile mb-3">
            <div class="level-left">
              <h2 class="title is-5 mb-0">
                Players &amp; Leaderboard ({{ sortedParticipants.length }})
              </h2>
            </div>
            <div class="level-right">
              <b-button
                type="is-danger"
                outlined
                size="is-small"
                icon-left="account-remove"
                :disabled="sortedParticipants.length === 0"
                @click="clearAllParticipants"
              >
                Clear All
              </b-button>
            </div>
          </div>
          <div v-if="sortedParticipants.length === 0" class="has-text-grey py-4">
            No players have joined yet.
          </div>
          <div
            v-for="(p, idx) in sortedParticipants"
            :key="p.id"
            class="level is-mobile box py-2 px-3 mb-2 has-background-light"
          >
            <div class="level-left">
              <span class="tag is-primary mr-2">#{{ idx + 1 }}</span>
              <strong>{{ p.nickname }}</strong>
            </div>
            <div class="level-right">
              <span class="tag is-dark mr-2">{{ p.score || 0 }} pts</span>
              <b-button
                type="is-danger"
                outlined
                size="is-small"
                icon-left="delete"
                title="Remove this player"
                @click="removeParticipant(p)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <EditJoinCodeModal
      v-model="showEditCodeModal"
      :quiz="quiz"
      @updated="onCodeUpdated"
    />
  </div>
</template>

<style scoped>
.host-hero {
  position: relative;
  overflow: hidden;
  background: linear-gradient(120deg, #4c1d95 0%, #6d28d9 50%, #7c3aed 100%);
}

.hero-shapes .shape {
  position: absolute;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  pointer-events: none;
  animation: floatSlow 8s ease-in-out infinite;
}
.shape-1 { width: 160px; height: 160px; top: -40px; left: -30px; }
.shape-2 { width: 110px; height: 110px; bottom: -30px; left: 40%; animation-delay: 2s; }
.shape-3 { width: 140px; height: 140px; top: -50px; right: 18%; animation-delay: 4s; }

.code-spotlight {
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
}

.code-text {
  letter-spacing: 0.12em;
}

.lobby-stage {
  background: linear-gradient(180deg, #ffffff 0%, #f8f6ff 100%);
  min-height: 320px;
}

.lobby-pulse-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: linear-gradient(135deg, #6d28d9, #8b5cf6);
  animation: pulseGlow 2.2s infinite;
}

.chips-wrap {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}

.player-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #fff;
  padding: 8px 16px 8px 8px;
  border-radius: 999px;
  box-shadow: 0 6px 16px rgba(91, 33, 182, 0.12);
  border: 1px solid rgba(121, 87, 213, 0.16);
  font-weight: 700;
  animation: bobble 3.2s ease-in-out infinite;
}

.chip-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.95rem;
}

.chip-avatar-img {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
}

.player-pop-enter-active {
  animation: popIn 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.player-pop-leave-active {
  transition: all 0.25s ease;
}
.player-pop-leave-to {
  opacity: 0;
  transform: scale(0.7);
}

.timer-urgent {
  animation: pulseUrgent 0.7s infinite;
}

.host-option-card {
  display: flex;
  align-items: center;
  padding: 1rem 1.25rem;
  border-radius: 12px;
  color: #fff;
  font-size: 1.05rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}
.opt-red { background: #e11d48; }
.opt-blue { background: #2563eb; }
.opt-yellow { background: #d97706; }
.opt-green { background: #059669; }

.trophy-bounce {
  animation: bobble 2s ease-in-out infinite;
}

.podium-stage {
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 16px;
}

.podium-col {
  width: 120px;
  text-align: center;
}

.podium-name {
  font-weight: 700;
  font-size: 1rem;
  margin-bottom: 2px;
}

.podium-pts {
  font-size: 0.85rem;
  color: #6b7280;
  margin-bottom: 8px;
}

.podium-bar {
  color: #fff;
  font-weight: 800;
  font-size: 1.5rem;
  border-radius: 12px 12px 0 0;
  display: flex;
  align-items: center;
  justify-content: center;
  animation: riseUp 0.6s ease-out;
}
.bar-1 { height: 130px; background: linear-gradient(180deg, #f59e0b, #d97706); }
.bar-2 { height: 95px; background: linear-gradient(180deg, #94a3b8, #64748b); }
.bar-3 { height: 70px; background: linear-gradient(180deg, #d97706, #92400e); }

@keyframes popIn {
  0% { opacity: 0; transform: scale(0.4) translateY(16px); }
  100% { opacity: 1; transform: scale(1) translateY(0); }
}

@keyframes bobble {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
}

@keyframes floatSlow {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(12px) scale(1.06); }
}

@keyframes pulseGlow {
  0% { box-shadow: 0 0 0 0 rgba(124, 58, 237, 0.5); }
  70% { box-shadow: 0 0 0 18px rgba(124, 58, 237, 0); }
  100% { box-shadow: 0 0 0 0 rgba(124, 58, 237, 0); }
}

@keyframes pulseUrgent {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.08); }
}

@keyframes riseUp {
  0% { transform: scaleY(0.2); transform-origin: bottom; opacity: 0; }
  100% { transform: scaleY(1); transform-origin: bottom; opacity: 1; }
}
</style>
