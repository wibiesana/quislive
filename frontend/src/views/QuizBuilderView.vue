<script setup>
import { ref, onMounted, getCurrentInstance } from 'vue'
import { useRoute } from 'vue-router'
import padi, { unwrapItem, unwrapItems, extractErrorMessage } from '@/lib/padi'
import RichQuestionEditor from '@/components/RichQuestionEditor.vue'
import EditJoinCodeModal from '@/components/EditJoinCodeModal.vue'
import { sanitizeQuestionHtml } from '@/lib/sanitizeHtml'

const route = useRoute()
const app = getCurrentInstance()
const quizId = route.params.id

const quiz = ref(null)
const questions = ref([])
const loading = ref(true)
const saving = ref(false)
const showForm = ref(false)
const showEditCodeModal = ref(false)
const editingId = ref('')

function onCodeUpdated(payload) {
  if (payload?.quiz) {
    quiz.value = payload.quiz
  }
}

const form = ref({
  question_text: '',
  options: ['', '', '', ''],
  correct_option: 0,
  time_limit: 20,
  max_points: 1000,
})

function parseOptions(opts) {
  if (Array.isArray(opts)) return opts
  if (typeof opts === 'string') {
    try {
      return JSON.parse(opts)
    } catch {
      return []
    }
  }
  return []
}

async function loadData() {
  loading.value = true
  try {
    const [qRes, listRes] = await Promise.all([
      padi.table('quizzes').getOne(quizId),
      padi.table('questions').getFullList({
        filter: `quiz_id='${quizId}'`,
        sort: 'order_index',
      }),
    ])
    quiz.value = unwrapItem(qRes)
    questions.value = unwrapItems(listRes).map((item) => ({
      ...item,
      options: parseOptions(item.options),
    }))
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to load quiz data'),
      type: 'is-danger',
    })
  } finally {
    loading.value = false
  }
}

function hasQuestionContent(html) {
  if (!html) return false
  if (/<img\b/i.test(html)) return true
  const stripped = html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim()
  return stripped.length > 0
}

function resetForm() {
  editingId.value = ''
  showForm.value = false
  form.value = {
    question_text: '',
    options: ['', '', '', ''],
    correct_option: 0,
    time_limit: 20,
    max_points: 1000,
  }
}

function startCreate() {
  resetForm()
  showForm.value = true
}

function startEdit(q) {
  editingId.value = q.id
  showForm.value = true
  form.value = {
    question_text: q.question_text || '',
    options: [...(q.options || ['', '', '', ''])],
    correct_option: Number(q.correct_option ?? 0),
    time_limit: Number(q.time_limit || 20),
    max_points: Number(q.max_points || 1000),
  }
}

async function addQuestion() {
  const cleanOpts = form.value.options.map((o) => o.trim())
  if (!hasQuestionContent(form.value.question_text) || cleanOpts.some((o) => !o)) {
    app?.proxy?.$buefy?.toast.open({
      message: 'Please enter the question (text/image) and all four answer options',
      type: 'is-warning',
    })
    return
  }

  saving.value = true
  try {
    const sanitizedHtml = sanitizeQuestionHtml(form.value.question_text)
    if (editingId.value) {
      const res = await padi.table('questions').update(editingId.value, {
        question_text: sanitizedHtml,
        options: cleanOpts,
        correct_option: Number(form.value.correct_option),
        time_limit: Number(form.value.time_limit || 20),
        max_points: Number(form.value.max_points || 1000),
      })
      const updated = unwrapItem(res)
      questions.value = questions.value.map((item) =>
        item.id === editingId.value
          ? { ...updated, options: parseOptions(updated.options) }
          : item
      )
      app?.proxy?.$buefy?.toast.open({ message: 'Question updated', type: 'is-success' })
    } else {
      const nextIndex = questions.value.length
      const res = await padi.table('questions').create({
        quiz_id: quizId,
        order_index: nextIndex,
        question_text: sanitizedHtml,
        options: cleanOpts,
        correct_option: Number(form.value.correct_option),
        time_limit: Number(form.value.time_limit || 20),
        max_points: Number(form.value.max_points || 1000),
      })
      const created = unwrapItem(res)
      questions.value.push({
        ...created,
        options: parseOptions(created.options),
      })
      app?.proxy?.$buefy?.toast.open({ message: 'Question added', type: 'is-success' })
    }
    resetForm()
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to save question'),
      type: 'is-danger',
    })
  } finally {
    saving.value = false
  }
}

async function deleteQuestion(q) {
  try {
    await padi.table('questions').delete(q.id)
    questions.value = questions.value.filter((item) => item.id !== q.id)
    app?.proxy?.$buefy?.toast.open({ message: 'Question deleted', type: 'is-info' })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to delete question'),
      type: 'is-danger',
    })
  }
}

onMounted(loadData)
</script>

<template>
  <div>
    <div class="level mb-4">
      <div class="level-left">
        <div>
          <router-link :to="{ name: 'host-dashboard' }" class="is-size-7">
            &larr; Back to Dashboard
          </router-link>
          <h1 class="title is-3 mt-1">{{ quiz?.title || 'Question Builder' }}</h1>
          <p v-if="quiz" class="subtitle is-6">
            Join Code: <b-tag type="is-primary">{{ quiz.code }}</b-tag>
            <b-button
              size="is-small"
              type="is-light"
              icon-left="pencil"
              class="ml-2"
              @click="showEditCodeModal = true"
            >
              Edit Code
            </b-button>
          </p>
        </div>
      </div>
      <div class="level-right">
        <b-button
          v-if="quiz"
          tag="router-link"
          :to="{ name: 'host-live', params: { id: quiz.id } }"
          type="is-success"
          size="is-medium"
          icon-left="play"
        >
          Open Live Room
        </b-button>
      </div>
    </div>

    <b-modal
      v-model="showForm"
      has-modal-card
      custom-class="right-drawer-modal"
      :can-cancel="['escape']"
    >
      <form @submit.prevent="addQuestion" class="drawer-form">
        <div class="modal-card drawer-card">
          <header class="modal-card-head">
            <p class="modal-card-title">
              {{ editingId ? 'Edit Question' : 'Add New Question' }}
            </p>
            <b-button
              type="is-light"
              size="is-small"
              rounded
              icon-left="close"
              aria-label="Close"
              @click="resetForm"
            />
          </header>

          <section class="modal-card-body">
            <b-field label="Question (WYSIWYG &amp; Image)">
              <RichQuestionEditor v-model="form.question_text" />
            </b-field>

            <b-field label="Answer Options (click A/B/C/D to mark the correct answer)">
              <div>
                <b-field v-for="idx in [0, 1, 2, 3]" :key="idx" class="mb-2">
                  <p class="control">
                    <b-button
                      native-type="button"
                      :type="Number(form.correct_option) === idx ? 'is-success' : 'is-light'"
                      :icon-left="Number(form.correct_option) === idx ? 'check' : undefined"
                      title="Mark as correct answer"
                      @click="form.correct_option = idx"
                    >
                      <strong>{{ String.fromCharCode(65 + idx) }}</strong>
                    </b-button>
                  </p>
                  <b-input
                    v-model="form.options[idx]"
                    :placeholder="`Option ${String.fromCharCode(65 + idx)}`"
                    expanded
                    validation-message="Please fill out this field."
                    required
                  />
                </b-field>
              </div>
            </b-field>

            <div class="columns">
              <div class="column">
                <b-field label="Time Limit (sec)">
                  <b-input v-model.number="form.time_limit" type="number" min="5" max="120" />
                </b-field>
              </div>
              <div class="column">
                <b-field label="Max Points">
                  <b-input v-model.number="form.max_points" type="number" min="100" step="100" />
                </b-field>
              </div>
            </div>
          </section>

          <footer class="modal-card-foot is-justify-content-flex-end">
            <b-button @click="resetForm">Cancel</b-button>
            <b-button
              native-type="submit"
              type="is-primary"
              :loading="saving"
              :icon-left="editingId ? 'content-save' : 'plus'"
            >
              {{ editingId ? 'Save Changes' : 'Save Question' }}
            </b-button>
          </footer>
        </div>
      </form>
    </b-modal>

    <div class="box">
      <div class="level is-mobile mb-4">
        <div class="level-left">
          <h2 class="title is-5 mb-0">Questions ({{ questions.length }})</h2>
        </div>
        <div class="level-right">
          <b-button
            type="is-primary"
            icon-left="plus"
            @click="startCreate"
          >
            Add Question
          </b-button>
        </div>
      </div>

      <b-loading :is-full-page="false" v-model="loading" />

      <div v-if="!loading && questions.length === 0" class="has-text-grey py-5 has-text-centered">
        No questions yet. Click <strong>Add Question</strong> to create your first question.
      </div>

      <div
        v-for="(q, i) in questions"
        :key="q.id"
        class="box has-background-light mb-3 p-4"
      >
        <div class="level is-mobile mb-2">
          <div class="level-left" style="max-width: 78%">
            <span class="tag is-dark mr-2">#{{ i + 1 }}</span>
            <div class="content mb-0" v-html="sanitizeQuestionHtml(q.question_text)" />
          </div>
          <div class="level-right">
            <div class="buttons are-small">
              <b-button
                type="is-info"
                outlined
                icon-left="pencil"
                @click="startEdit(q)"
              />
              <b-button
                type="is-danger"
                outlined
                icon-left="delete"
                @click="deleteQuestion(q)"
              />
            </div>
          </div>
        </div>

        <div class="columns is-multiline is-mobile mt-1">
          <div
            v-for="(opt, oIdx) in q.options"
            :key="oIdx"
            class="column is-6 py-1"
          >
            <span
              class="tag is-fullwidth is-justify-content-flex-start"
              :class="Number(q.correct_option) === oIdx ? 'is-success' : 'is-white'"
            >
              <strong class="mr-2">{{ String.fromCharCode(65 + oIdx) }}.</strong> {{ opt }}
            </span>
          </div>
        </div>

        <div class="is-size-7 has-text-grey mt-2">
          Time: {{ q.time_limit }}s &bull; Max Points: {{ q.max_points }}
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

<style>
.right-drawer-modal {
  flex-direction: row !important;
  justify-content: flex-end !important;
  align-items: stretch !important;
}

.right-drawer-modal .animation-content,
.right-drawer-modal .modal-content {
  margin: 0 0 0 auto !important;
  max-height: 100vh !important;
  height: 100vh !important;
  width: auto !important;
  display: flex;
}

.right-drawer-modal .drawer-form {
  display: flex;
  height: 100vh;
}

.right-drawer-modal .drawer-card {
  width: 640px;
  max-width: 95vw;
  height: 100vh;
  max-height: 100vh;
  margin: 0;
  border-radius: 0;
  display: flex;
  flex-direction: column;
}

.right-drawer-modal .modal-card-head,
.right-drawer-modal .modal-card-foot {
  border-radius: 0;
}

.right-drawer-modal .modal-card-body {
  flex: 1;
  overflow-y: auto;
}
</style>
