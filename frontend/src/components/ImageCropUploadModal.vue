<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted, getCurrentInstance } from 'vue'
import padi, { unwrapItem, extractErrorMessage } from '@/lib/padi'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  bucket: { type: String, default: 'quiz-images' },
  lockAspectRatio: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue', 'uploaded'])
const app = getCurrentInstance()

const canvasRef = ref(null)
const rawFile = ref(null)
const loadedImg = ref(null)

const aspectRatio = ref('free')
const maxWidth = ref(1200)
const quality = ref(0.8)
const format = ref('image/webp')

const originalBytes = ref(0)
const compressedBytes = ref(0)
const compressedBlob = ref(null)
const compressedPreviewUrl = ref('')
const uploading = ref(false)

// Crop rect in image natural coordinates
const crop = ref({ x: 0, y: 0, w: 0, h: 0 })
const displayScale = ref(1)
const canvasSize = ref({ w: 0, h: 0 })

// Interaction state: 'move' | 'draw' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | null
const activeAction = ref(null)
const startPoint = ref({ x: 0, y: 0 })
const startCrop = ref({ x: 0, y: 0, w: 0, h: 0 })

const isOpen = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const savingsPercent = computed(() => {
  if (!originalBytes.value || !compressedBytes.value) return 0
  return Math.max(0, Math.round((1 - compressedBytes.value / originalBytes.value) * 100))
})

const cropBoxStyle = computed(() => ({
  left: `${crop.value.x * displayScale.value}px`,
  top: `${crop.value.y * displayScale.value}px`,
  width: `${crop.value.w * displayScale.value}px`,
  height: `${crop.value.h * displayScale.value}px`,
}))

function formatKB(bytes) {
  if (!bytes) return '0 KB'
  return `${(bytes / 1024).toFixed(1)} KB`
}

function resetState() {
  rawFile.value = null
  loadedImg.value = null
  originalBytes.value = 0
  compressedBytes.value = 0
  compressedBlob.value = null
  activeAction.value = null
  if (compressedPreviewUrl.value) {
    URL.revokeObjectURL(compressedPreviewUrl.value)
    compressedPreviewUrl.value = ''
  }
}

watch(isOpen, (open) => {
  if (open) {
    aspectRatio.value = props.lockAspectRatio || 'free'
  } else {
    resetState()
  }
})

onMounted(() => {
  window.addEventListener('mousemove', onGlobalMove)
  window.addEventListener('mouseup', onGlobalUp)
})

onUnmounted(() => {
  window.removeEventListener('mousemove', onGlobalMove)
  window.removeEventListener('mouseup', onGlobalUp)
})

function onFileChange(event) {
  const file = event.target?.files?.[0]
  if (!file) return
  rawFile.value = file
  originalBytes.value = file.size

  const reader = new FileReader()
  reader.onload = (e) => {
    const img = new Image()
    img.onload = async () => {
      loadedImg.value = img
      applyAspectPreset()
      await nextTick()
      drawPreviewCanvas()
      generateCompressed()
    }
    img.src = e.target.result
  }
  reader.readAsDataURL(file)
}

function getRatioValue() {
  if (aspectRatio.value === 'free') return null
  const [rw, rh] = aspectRatio.value.split(':').map(Number)
  return rw / rh
}

function applyAspectPreset() {
  const img = loadedImg.value
  if (!img) return
  const iw = img.naturalWidth
  const ih = img.naturalHeight
  const targetRatio = getRatioValue()

  if (!targetRatio) {
    crop.value = { x: 0, y: 0, w: iw, h: ih }
    return
  }

  let w = iw
  let h = Math.round(w / targetRatio)
  if (h > ih) {
    h = ih
    w = Math.round(h * targetRatio)
  }
  crop.value = {
    x: Math.round((iw - w) / 2),
    y: Math.round((ih - h) / 2),
    w,
    h,
  }
}

function resetCropFull() {
  applyAspectPreset()
  drawPreviewCanvas()
  generateCompressed()
}

watch(aspectRatio, () => {
  applyAspectPreset()
  drawPreviewCanvas()
  generateCompressed()
})

watch([maxWidth, quality, format], () => {
  generateCompressed()
})

function drawPreviewCanvas() {
  const canvas = canvasRef.value
  const img = loadedImg.value
  if (!canvas || !img) return

  const maxPreviewW = 540
  const maxPreviewH = 340
  const scale = Math.min(maxPreviewW / img.naturalWidth, maxPreviewH / img.naturalHeight, 1)
  displayScale.value = scale

  const cw = Math.round(img.naturalWidth * scale)
  const ch = Math.round(img.naturalHeight * scale)
  canvas.width = cw
  canvas.height = ch
  canvasSize.value = { w: cw, h: ch }

  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, cw, ch)
  ctx.drawImage(img, 0, 0, cw, ch)
}

function getImagePoint(e) {
  const rect = canvasRef.value.getBoundingClientRect()
  const scale = displayScale.value || 1
  return {
    x: Math.max(0, Math.min(loadedImg.value.naturalWidth, (e.clientX - rect.left) / scale)),
    y: Math.max(0, Math.min(loadedImg.value.naturalHeight, (e.clientY - rect.top) / scale)),
  }
}

function startAction(action, e) {
  if (!loadedImg.value) return
  e.preventDefault()
  e.stopPropagation()
  activeAction.value = action
  startPoint.value = getImagePoint(e)
  startCrop.value = { ...crop.value }
}

function onGlobalMove(e) {
  if (!activeAction.value || !loadedImg.value) return
  const pt = getImagePoint(e)
  const iw = loadedImg.value.naturalWidth
  const ih = loadedImg.value.naturalHeight
  const minSize = 30
  const ratio = getRatioValue()

  if (activeAction.value === 'move') {
    const dx = pt.x - startPoint.value.x
    const dy = pt.y - startPoint.value.y
    const nx = Math.max(0, Math.min(iw - startCrop.value.w, startCrop.value.x + dx))
    const ny = Math.max(0, Math.min(ih - startCrop.value.h, startCrop.value.y + dy))
    crop.value = { ...startCrop.value, x: Math.round(nx), y: Math.round(ny) }
    return
  }

  if (activeAction.value === 'draw') {
    let x = Math.min(startPoint.value.x, pt.x)
    let y = Math.min(startPoint.value.y, pt.y)
    let w = Math.max(minSize, Math.abs(pt.x - startPoint.value.x))
    let h = Math.max(minSize, Math.abs(pt.y - startPoint.value.y))
    if (ratio) {
      h = w / ratio
      if (y + h > ih) {
        h = ih - y
        w = h * ratio
      }
    }
    crop.value = {
      x: Math.round(x),
      y: Math.round(y),
      w: Math.round(Math.min(w, iw - x)),
      h: Math.round(Math.min(h, ih - y)),
    }
    return
  }

  // Handle 8-way resize
  let left = startCrop.value.x
  let top = startCrop.value.y
  let right = startCrop.value.x + startCrop.value.w
  let bottom = startCrop.value.y + startCrop.value.h
  const dx = pt.x - startPoint.value.x
  const dy = pt.y - startPoint.value.y
  const act = activeAction.value

  if (act.includes('w')) left = Math.max(0, Math.min(right - minSize, left + dx))
  if (act.includes('e')) right = Math.min(iw, Math.max(left + minSize, right + dx))
  if (act.includes('n')) top = Math.max(0, Math.min(bottom - minSize, top + dy))
  if (act.includes('s')) bottom = Math.min(ih, Math.max(top + minSize, bottom + dy))

  let w = right - left
  let h = bottom - top

  if (ratio) {
    if (act === 'n' || act === 's') {
      w = Math.min(iw - left, h * ratio)
    } else {
      h = Math.min(ih - top, w / ratio)
      w = h * ratio
    }
  }

  crop.value = {
    x: Math.round(left),
    y: Math.round(top),
    w: Math.max(minSize, Math.round(w)),
    h: Math.max(minSize, Math.round(h)),
  }
}

function onGlobalUp() {
  if (!activeAction.value) return
  activeAction.value = null
  generateCompressed()
}

function generateCompressed() {
  const img = loadedImg.value
  if (!img || crop.value.w <= 0 || crop.value.h <= 0) return

  const targetMaxW = Number(maxWidth.value || 1200)
  const ratio = targetMaxW > 0 && crop.value.w > targetMaxW ? targetMaxW / crop.value.w : 1
  const outW = Math.max(1, Math.round(crop.value.w * ratio))
  const outH = Math.max(1, Math.round(crop.value.h * ratio))

  const offscreen = document.createElement('canvas')
  offscreen.width = outW
  offscreen.height = outH
  const ctx = offscreen.getContext('2d')
  ctx.drawImage(
    img,
    crop.value.x,
    crop.value.y,
    crop.value.w,
    crop.value.h,
    0,
    0,
    outW,
    outH
  )

  offscreen.toBlob(
    (blob) => {
      if (!blob) return
      compressedBlob.value = blob
      compressedBytes.value = blob.size
      if (compressedPreviewUrl.value) URL.revokeObjectURL(compressedPreviewUrl.value)
      compressedPreviewUrl.value = URL.createObjectURL(blob)
    },
    format.value,
    Number(quality.value)
  )
}

async function uploadImage() {
  if (!compressedBlob.value) return
  uploading.value = true
  try {
    const ext = format.value === 'image/webp' ? 'webp' : 'jpg'
    const baseName = (rawFile.value?.name || 'soal').replace(/\.[^.]+$/, '')
    const file = new File([compressedBlob.value], `${baseName}_${Date.now()}.${ext}`, {
      type: format.value,
    })

    const bucketName = props.bucket || 'quiz-images'
    const res = await padi.storage.upload(bucketName, file)
    const item = unwrapItem(res)
    const finalUrl = item?.url
      ? padi.files.getUrl(item.url)
      : padi.files.getUrl(bucketName, item?.filename || file.name)

    emit('uploaded', finalUrl)
    isOpen.value = false
    app?.proxy?.$buefy?.toast.open({
      message: `Image uploaded (${formatKB(compressedBytes.value)})`,
      type: 'is-success',
    })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to upload image'),
      type: 'is-danger',
    })
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <b-modal v-model="isOpen" has-modal-card trap-focus>
    <div class="modal-card" style="width: 700px; max-width: 96vw">
      <header class="modal-card-head">
        <p class="modal-card-title">Upload, Crop &amp; Compress Image</p>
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
        <b-field label="Select Image">
          <div class="file has-name is-fullwidth is-primary">
            <label class="file-label">
              <input class="file-input" type="file" accept="image/*" @change="onFileChange" />
              <span class="file-cta">
                <b-icon icon="upload" size="is-small" class="mr-1" />
                <span class="file-label">Choose File...</span>
              </span>
              <span class="file-name">
                {{ rawFile?.name || 'No file selected' }}
              </span>
            </label>
          </div>
        </b-field>

        <div v-if="loadedImg" class="mt-3">
          <div class="columns is-mobile is-multiline">
            <div class="column is-4">
              <b-field label="Aspect Ratio">
                <b-select
                  v-model="aspectRatio"
                  size="is-small"
                  expanded
                  :disabled="Boolean(lockAspectRatio)"
                >
                  <option value="free">Free</option>
                  <option value="16:9">16:9 (Widescreen)</option>
                  <option value="4:3">4:3 (Standard)</option>
                  <option value="1:1">1:1 (Square)</option>
                </b-select>
              </b-field>
            </div>
            <div class="column is-4">
              <b-field label="Max Width">
                <b-select v-model.number="maxWidth" size="is-small" expanded>
                  <option :value="800">800 px (Light)</option>
                  <option :value="1200">1200 px (Balanced)</option>
                  <option :value="1600">1600 px (Sharp)</option>
                  <option :value="0">Original Size</option>
                </b-select>
              </b-field>
            </div>
            <div class="column is-4">
              <b-field label="Output Format">
                <b-select v-model="format" size="is-small" expanded>
                  <option value="image/webp">WebP (Smaller)</option>
                  <option value="image/jpeg">JPEG</option>
                </b-select>
              </b-field>
            </div>
          </div>

          <b-field :label="`Compression Quality: ${Math.round(quality * 100)}%`">
            <b-slider
              v-model="quality"
              :min="0.3"
              :max="0.95"
              :step="0.05"
              type="is-primary"
            />
          </b-field>

          <div class="level is-mobile mb-2">
            <div class="level-left">
              <p class="is-size-7 has-text-grey">
                Drag the box to move, or drag the 8 handles to crop:
              </p>
            </div>
            <div class="level-right">
              <b-button size="is-small" type="is-light" icon-left="crop-free" @click="resetCropFull">
                Reset Area
              </b-button>
            </div>
          </div>

          <div class="cropper-stage has-background-dark p-3">
            <div
              class="cropper-container"
              :style="{ width: `${canvasSize.w}px`, height: `${canvasSize.h}px` }"
              @mousedown="startAction('draw', $event)"
            >
              <canvas ref="canvasRef" class="cropper-canvas" />

              <div
                class="cropper-box"
                :style="cropBoxStyle"
                @mousedown="startAction('move', $event)"
              >
                <span class="grid-v grid-v1" />
                <span class="grid-v grid-v2" />
                <span class="grid-h grid-h1" />
                <span class="grid-h grid-h2" />

                <span
                  v-for="dir in ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']"
                  :key="dir"
                  class="crop-handle"
                  :class="`handle-${dir}`"
                  @mousedown="startAction(dir, $event)"
                />
              </div>
            </div>
          </div>

          <div class="level is-mobile mt-3 box py-2 px-3 has-background-light">
            <div class="level-left">
              <span class="is-size-7">
                Crop: <strong>{{ crop.w }}&times;{{ crop.h }} px</strong> &bull;
                Original: <strong>{{ formatKB(originalBytes) }}</strong> &rarr; Output:
                <strong class="has-text-success">{{ formatKB(compressedBytes) }}</strong>
              </span>
            </div>
            <div class="level-right">
              <span class="tag is-success is-light">Saved {{ savingsPercent }}%</span>
            </div>
          </div>
        </div>
      </section>

      <footer class="modal-card-foot is-justify-content-flex-end">
        <b-button @click="isOpen = false">Cancel</b-button>
        <b-button
          type="is-primary"
          icon-left="cloud-upload"
          :disabled="!compressedBlob"
          :loading="uploading"
          @click="uploadImage"
        >
          Upload &amp; Insert
        </b-button>
      </footer>
    </div>
  </b-modal>
</template>

<style scoped>
.cropper-stage {
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 8px;
  overflow: hidden;
  user-select: none;
}

.cropper-container {
  position: relative;
  cursor: crosshair;
}

.cropper-canvas {
  display: block;
}

.cropper-box {
  position: absolute;
  border: 2px solid #fff;
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.55);
  cursor: move;
  box-sizing: border-box;
}

.grid-v,
.grid-h {
  position: absolute;
  background: rgba(255, 255, 255, 0.35);
  pointer-events: none;
}
.grid-v {
  top: 0;
  bottom: 0;
  width: 1px;
}
.grid-v1 {
  left: 33.333%;
}
.grid-v2 {
  left: 66.666%;
}
.grid-h {
  left: 0;
  right: 0;
  height: 1px;
}
.grid-h1 {
  top: 33.333%;
}
.grid-h2 {
  top: 66.666%;
}

.crop-handle {
  position: absolute;
  width: 11px;
  height: 11px;
  background: #7957d5;
  border: 1.5px solid #fff;
  border-radius: 2px;
}

.handle-nw { top: -6px; left: -6px; cursor: nwse-resize; }
.handle-n  { top: -6px; left: 50%; transform: translateX(-50%); cursor: ns-resize; }
.handle-ne { top: -6px; right: -6px; cursor: nesw-resize; }
.handle-e  { top: 50%; right: -6px; transform: translateY(-50%); cursor: ew-resize; }
.handle-se { bottom: -6px; right: -6px; cursor: nwse-resize; }
.handle-s  { bottom: -6px; left: 50%; transform: translateX(-50%); cursor: ns-resize; }
.handle-sw { bottom: -6px; left: -6px; cursor: nesw-resize; }
.handle-w  { top: 50%; left: -6px; transform: translateY(-50%); cursor: ew-resize; }
</style>
