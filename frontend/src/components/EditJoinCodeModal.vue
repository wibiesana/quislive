<script setup>
import { ref, computed, watch, getCurrentInstance } from 'vue'
import padi, { unwrapItem, unwrapItems, extractErrorMessage } from '@/lib/padi'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  quiz: { type: Object, default: null },
})

const emit = defineEmits(['update:modelValue', 'updated'])
const app = getCurrentInstance()

const code = ref('')
const clearParticipants = ref(true)
const participantCount = ref(0)
const checking = ref(false)
const saving = ref(false)

const isOpen = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

function generateRandomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  code.value = out
}

watch(isOpen, async (open) => {
  if (!open || !props.quiz?.id) return
  code.value = props.quiz.code || ''
  clearParticipants.value = true
  participantCount.value = 0
  checking.value = true
  try {
    const res = await padi.table('participants').getFullList({
      filter: `quiz_id='${props.quiz.id}'`,
    })
    participantCount.value = unwrapItems(res).length
  } catch {
    participantCount.value = 0
  } finally {
    checking.value = false
  }
})

async function saveCode() {
  const cleanCode = code.value.trim().toUpperCase()
  if (!cleanCode || !/^[A-Z0-9]{4,12}$/.test(cleanCode)) {
    app?.proxy?.$buefy?.toast.open({
      message: 'Join code must be 4–12 alphanumeric characters',
      type: 'is-warning',
    })
    return
  }

  saving.value = true
  try {
    const res = await padi.post('/api/fn/quiz_update_code', {
      quiz_id: props.quiz.id,
      code: cleanCode,
      clear_previous_participants: clearParticipants.value,
    })
    const payload = unwrapItem(res)
    emit('updated', payload)
    isOpen.value = false
    app?.proxy?.$buefy?.toast.open({
      message: payload.cleared_participants
        ? `Code updated to ${payload.quiz.code} & previous participants cleared`
        : `Join code updated to ${payload.quiz.code}`,
      type: 'is-success',
    })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to update join code'),
      type: 'is-danger',
    })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <b-modal v-model="isOpen" has-modal-card trap-focus>
    <form @submit.prevent="saveCode">
      <div class="modal-card" style="width: 460px; max-width: 95vw">
        <header class="modal-card-head">
          <p class="modal-card-title">Edit Join Code</p>
          <b-button
            type="is-light"
            size="is-small"
            rounded
            icon-left="close"
            aria-label="Close"
            @click="isOpen = false"
          />
        </header>

        <section class="modal-card-body">
          <b-field label="Join Code (4–12 alphanumeric characters)">
            <b-field>
              <b-input
                v-model="code"
                placeholder="e.g. QUIZ01"
                maxlength="12"
                expanded
                custom-class="has-text-weight-bold is-uppercase"
                validation-message="Please fill out this field."
                required
              />
              <p class="control">
                <b-button
                  native-type="button"
                  type="is-info"
                  outlined
                  icon-left="shuffle"
                  @click="generateRandomCode"
                >
                  Random
                </b-button>
              </p>
            </b-field>
          </b-field>

          <div class="box has-background-warning-light p-3 mt-3">
            <p class="is-size-7 mb-2">
              <span v-if="checking">Checking participant count...</span>
              <span v-else-if="participantCount > 0">
                This quiz has previously been used and has
                <strong>{{ participantCount }} participants</strong>.
              </span>
              <span v-else>No participants in this quiz yet (0 participants).</span>
            </p>
            <b-checkbox v-model="clearParticipants" type="is-danger">
              Clear all previous participants &amp; answers
            </b-checkbox>
          </div>
        </section>

        <footer class="modal-card-foot is-justify-content-flex-end">
          <b-button @click="isOpen = false">Cancel</b-button>
          <b-button native-type="submit" type="is-primary" :loading="saving">
            Save Code
          </b-button>
        </footer>
      </div>
    </form>
  </b-modal>
</template>
