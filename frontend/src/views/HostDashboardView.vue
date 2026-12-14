<script setup>
import { ref, onMounted, getCurrentInstance } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import padi, { unwrapItem, unwrapItems, extractErrorMessage } from '@/lib/padi'

const router = useRouter()
const auth = useAuthStore()
const app = getCurrentInstance()

const quizzes = ref([])
const loading = ref(false)
const showCreateModal = ref(false)
const creating = ref(false)

const newQuiz = ref({
  title: '',
  description: '',
})

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

function statusTagType(status) {
  if (status === 'waiting') return 'is-info'
  if (status === 'active') return 'is-success'
  if (status === 'finished') return 'is-dark'
  return 'is-light'
}

async function fetchQuizzes() {
  if (!auth.user?.id) return
  loading.value = true
  try {
    const res = await padi.table('quizzes').getFullList({
      filter: `host_id='${auth.user.id}'`,
      sort: '-created_at',
    })
    quizzes.value = unwrapItems(res)
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to load quizzes'),
      type: 'is-danger',
    })
  } finally {
    loading.value = false
  }
}

async function createQuiz() {
  if (!newQuiz.value.title.trim()) return
  creating.value = true
  try {
    const res = await padi.table('quizzes').create({
      title: newQuiz.value.title.trim(),
      description: newQuiz.value.description.trim(),
      code: generateCode(),
      host_id: auth.user.id,
      status: 'draft',
      current_question_index: -1,
      current_question_id: '',
      question_started_at: '',
    })
    const created = unwrapItem(res)
    showCreateModal.value = false
    newQuiz.value = { title: '', description: '' }
    app?.proxy?.$buefy?.toast.open({
      message: `Quiz created with code ${created.code}`,
      type: 'is-success',
    })
    router.push({ name: 'quiz-builder', params: { id: created.id } })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to create quiz'),
      type: 'is-danger',
    })
  } finally {
    creating.value = false
  }
}

function confirmDelete(quiz) {
  app?.proxy?.$buefy?.dialog.confirm({
    title: 'Delete Quiz',
    message: `Are you sure you want to delete <b>${quiz.title}</b>?`,
    confirmText: 'Delete',
    cancelText: 'Cancel',
    type: 'is-danger',
    onConfirm: async () => {
      try {
        await padi.table('quizzes').delete(quiz.id)
        quizzes.value = quizzes.value.filter((q) => q.id !== quiz.id)
        app?.proxy?.$buefy?.toast.open({ message: 'Quiz deleted', type: 'is-info' })
      } catch (err) {
        app?.proxy?.$buefy?.toast.open({
          message: extractErrorMessage(err, 'Failed to delete quiz'),
          type: 'is-danger',
        })
      }
    },
  })
}

onMounted(fetchQuizzes)
</script>

<template>
  <div>
    <div class="level mb-5">
      <div class="level-left">
        <div>
          <h1 class="title is-3">Host Dashboard</h1>
          <p class="is-size-6 has-text-grey">
            Create quizzes, manage questions, and host live sessions.
          </p>
        </div>
      </div>
      <div class="level-right">
        <b-button type="is-primary" icon-left="plus" @click="showCreateModal = true">
          Create New Quiz
        </b-button>
      </div>
    </div>

    <div class="box">
      <b-table :data="quizzes" :loading="loading" hoverable striped>
        <b-table-column field="title" label="Quiz Title" v-slot="{ row }">
          <strong>{{ row.title }}</strong>
          <div v-if="row.description" class="is-size-7 has-text-grey">
            {{ row.description }}
          </div>
        </b-table-column>

        <b-table-column field="code" label="Join Code" width="140" v-slot="{ row }">
          <b-tag type="is-primary" class="has-text-weight-bold is-medium">
            {{ row.code }}
          </b-tag>
        </b-table-column>

        <b-table-column field="status" label="Status" width="130" v-slot="{ row }">
          <b-tag :type="statusTagType(row.status)">{{ row.status }}</b-tag>
        </b-table-column>

        <b-table-column label="Actions" width="280" v-slot="{ row }">
          <div class="buttons are-small">
            <b-button
              tag="router-link"
              :to="{ name: 'quiz-builder', params: { id: row.id } }"
              type="is-info"
              outlined
              icon-left="pencil"
            >
              Questions
            </b-button>
            <b-button
              tag="router-link"
              :to="{ name: 'host-live', params: { id: row.id } }"
              type="is-success"
              icon-left="play"
            >
              Live Room
            </b-button>
            <b-button
              type="is-danger"
              outlined
              icon-left="delete"
              @click="confirmDelete(row)"
            />
          </div>
        </b-table-column>

        <template #empty>
          <div class="has-text-centered py-5 has-text-grey">
            No quizzes yet. Click <strong>Create New Quiz</strong> to get started!
          </div>
        </template>
      </b-table>
    </div>

    <b-modal v-model="showCreateModal" has-modal-card trap-focus>
      <form @submit.prevent="createQuiz">
        <div class="modal-card" style="width: 460px; max-width: 95vw">
          <header class="modal-card-head">
            <p class="modal-card-title">Create New Quiz</p>
            <b-button
              type="is-light"
              size="is-small"
              rounded
              icon-left="close"
              aria-label="Close"
              @click="showCreateModal = false"
            />
          </header>
          <section class="modal-card-body">
            <b-field label="Quiz Title">
              <b-input
                v-model="newQuiz.title"
                placeholder="e.g. General Knowledge Quiz"
                validation-message="Please fill out this field."
                required
              />
            </b-field>
            <b-field label="Description (Optional)">
              <b-input
                v-model="newQuiz.description"
                type="textarea"
                rows="2"
                placeholder="Short description about this quiz"
              />
            </b-field>
          </section>
          <footer class="modal-card-foot is-justify-content-flex-end">
            <b-button @click="showCreateModal = false">Cancel</b-button>
            <b-button native-type="submit" type="is-primary" :loading="creating">
              Create &amp; Add Questions
            </b-button>
          </footer>
        </div>
      </form>
    </b-modal>
  </div>
</template>
