<script setup>
import { ref, watch, onMounted, getCurrentInstance } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import padi, { unwrapItem, extractErrorMessage } from '@/lib/padi'
import {
  savePlayerSession,
  getActivePlayerSession,
  clearPlayerSession,
} from '@/lib/playerSession'

const router = useRouter()
const auth = useAuthStore()
const app = getCurrentInstance()

const code = ref('')
const nickname = ref('')

watch(
  () => auth.user,
  (u) => {
    if (u && !nickname.value.trim()) {
      nickname.value = u.name || u.username || u.email || ''
    } else if (!u) {
      nickname.value = ''
    }
  },
  { immediate: true }
)
const loading = ref(false)
const leaving = ref(false)
const activeSession = ref(null)

async function verifyActiveSession() {
  const saved = getActivePlayerSession()
  if (!saved?.quiz_id || !saved?.participant_id) return

  try {
    const res = await padi.get(
      `/api/fn/quiz_question?quiz_id=${saved.quiz_id}&participant_id=${saved.participant_id}`
    )
    const payload = unwrapItem(res)
    const quiz = payload?.quiz
    if (!quiz || quiz.status === 'finished') {
      clearPlayerSession(saved.quiz_id)
      return
    }
    // Check participant still exists in DB
    await padi.table('participants').getOne(saved.participant_id)
    activeSession.value = {
      ...saved,
      quiz_title: quiz.title,
      quiz_code: quiz.code,
      quiz_status: quiz.status,
    }
  } catch {
    clearPlayerSession(saved.quiz_id)
  }
}

function resumeQuiz() {
  if (!activeSession.value?.quiz_id) return
  router.push({ name: 'play-quiz', params: { quizId: activeSession.value.quiz_id } })
}

async function leaveActiveQuiz() {
  if (!activeSession.value) return
  leaving.value = true
  try {
    await padi.post('/api/fn/quiz_leave', {
      quiz_id: activeSession.value.quiz_id,
      participant_id: activeSession.value.participant_id,
      player_token: activeSession.value.player_token,
    })
    clearPlayerSession(activeSession.value.quiz_id)
    activeSession.value = null
    app?.proxy?.$buefy?.toast.open({
      message: 'Left the quiz session',
      type: 'is-info',
    })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to leave the quiz'),
      type: 'is-danger',
    })
  } finally {
    leaving.value = false
  }
}

async function joinQuiz() {
  const cleanCode = code.value.trim().toUpperCase()
  const cleanNick = nickname.value.trim()
  if (!cleanCode || !cleanNick) {
    app?.proxy?.$buefy?.toast.open({
      message: 'Please enter both the quiz code and your nickname',
      type: 'is-warning',
    })
    return
  }

  loading.value = true
  try {
    const res = await padi.post(
      '/api/fn/quiz_join',
      {
        code: cleanCode,
        nickname: cleanNick,
      },
      { signal: AbortSignal.timeout(10000) }
    )
    const payload = unwrapItem(res)
    const { participant, quiz } = payload

    savePlayerSession(quiz, participant)
    router.push({ name: 'play-quiz', params: { quizId: quiz.id } })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to join quiz'),
      type: 'is-danger',
      duration: 4000,
    })
  } finally {
    loading.value = false
  }
}

onMounted(verifyActiveSession)
</script>

<template>
  <div class="columns is-centered mt-1">
    <div class="column is-5-desktop is-7-tablet">
      <b-message
        v-if="activeSession"
        type="is-info"
        has-icon
        class="mb-3"
      >
        <p class="has-text-weight-semibold mb-1">
          You are currently joined in <strong>{{ activeSession.quiz_title }}</strong>
          ({{ activeSession.quiz_code }})
        </p>
        <p class="is-size-7 mb-2">
          Nickname: <strong>{{ activeSession.nickname }}</strong> &bull; Status:
          <strong>{{ activeSession.quiz_status }}</strong>
        </p>
        <div class="buttons are-small">
          <b-button type="is-primary" icon-left="play" @click="resumeQuiz">
            Resume Quiz
          </b-button>
          <b-button
            type="is-danger"
            outlined
            icon-left="close"
            :loading="leaving"
            @click="leaveActiveQuiz"
          >
            Leave / Cancel
          </b-button>
        </div>
      </b-message>

      <div class="box has-text-centered p-5 join-card">
        <div class="mb-2">
          <img
            src="/logo.svg"
            alt="QuisLive"
            style="width: 56px; height: 56px; border-radius: 14px; box-shadow: 0 8px 20px rgba(121, 87, 213, 0.3)"
          />
        </div>
        <h1 class="title is-3 mt-1 mb-1 has-text-weight-bold">QuisLive</h1>
        <p class="is-size-6 has-text-grey mb-3">
          Enter the quiz code from your Host and answer as fast as you can!
        </p>

        <form @submit.prevent="joinQuiz" class="has-text-left mt-3">
          <b-field label="Quiz Code">
            <b-input
              v-model="code"
              placeholder="e.g. A3K9P2"
              size="is-medium"
              maxlength="12"
              custom-class="has-text-centered has-text-weight-bold is-uppercase"
              validation-message="Please fill out this field."
              required
            />
          </b-field>

          <b-field label="Nickname">
            <b-input
              v-model="nickname"
              placeholder="Your name on the leaderboard"
              size="is-medium"
              maxlength="40"
              icon="account"
              validation-message="Please fill out this field."
              required
            />
          </b-field>

          <b-button
            native-type="submit"
            type="is-primary"
            size="is-medium"
            expanded
            :loading="loading"
            class="mt-3"
          >
            Join Now
          </b-button>
        </form>

        <hr class="my-3" />
        <p class="is-size-7 has-text-grey">
          Want to create your own quiz?
          <router-link :to="{ name: 'host-dashboard' }" class="has-text-weight-semibold">
            Open Host Dashboard
          </router-link>
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.join-card {
  border-top: 6px solid #7957d5;
}

.join-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: linear-gradient(135deg, #5b21b6, #7957d5);
  box-shadow: 0 8px 20px rgba(121, 87, 213, 0.35);
}
</style>
