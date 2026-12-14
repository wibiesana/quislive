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
      message: 'Kode gabung harus 4–12 karakter huruf atau angka',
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
        ? `Kode diubah ke ${payload.quiz.code} & peserta sebelumnya dihapus`
        : `Kode gabung diubah ke ${payload.quiz.code}`,
      type: 'is-success',
    })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Gagal mengubah kode gabung'),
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
          <p class="modal-card-title">Edit Kode Gabung</p>
          <button type="button" class="delete" @click="isOpen = false" />
        </header>

        <section class="modal-card-body">
          <b-field label="Kode Gabung (4–12 karakter huruf/angka)">
            <b-field>
              <b-input
                v-model="code"
                placeholder="Contoh: QUIZ01"
                maxlength="12"
                expanded
                custom-class="has-text-weight-bold is-uppercase"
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
                  Acak
                </b-button>
              </p>
            </b-field>
          </b-field>

          <div class="box has-background-warning-light p-3 mt-3">
            <p class="is-size-7 mb-2">
              <span v-if="checking">Memeriksa jumlah peserta...</span>
              <span v-else-if="participantCount > 0">
                Kuis ini sebelumnya sudah digunakan dan memiliki
                <strong>{{ participantCount }} peserta</strong>.
              </span>
              <span v-else>Belum ada peserta pada kuis ini (0 peserta).</span>
            </p>
            <b-checkbox v-model="clearParticipants" type="is-danger">
              Hapus semua peserta &amp; jawaban sebelumnya
            </b-checkbox>
          </div>
        </section>

        <footer class="modal-card-foot is-justify-content-flex-end">
          <b-button @click="isOpen = false">Batal</b-button>
          <b-button native-type="submit" type="is-primary" :loading="saving">
            Simpan Kode
          </b-button>
        </footer>
      </div>
    </form>
  </b-modal>
</template>
