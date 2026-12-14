<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import ImageCropUploadModal from '@/components/ImageCropUploadModal.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: 'Tulis pertanyaan di sini...' },
})

const emit = defineEmits(['update:modelValue'])

const wrapperRef = ref(null)
const editorRef = ref(null)
const showImageModal = ref(false)
let savedRange = null

// Interactive image resize state
const selectedImg = ref(null)
const boxRect = ref({ top: 0, left: 0, width: 0, height: 0 })
let resizeMode = null // 'e' | 's' | 'se'
let startPointer = { x: 0, y: 0 }
let startSize = { w: 0, h: 0 }

function syncFromProp(val) {
  if (!editorRef.value) return
  if (editorRef.value.innerHTML !== (val || '')) {
    editorRef.value.innerHTML = val || ''
    clearSelectedImg()
  }
}

onMounted(() => {
  syncFromProp(props.modelValue)
  window.addEventListener('mousemove', onResizeMove)
  window.addEventListener('mouseup', onResizeEnd)
})

onUnmounted(() => {
  window.removeEventListener('mousemove', onResizeMove)
  window.removeEventListener('mouseup', onResizeEnd)
})

watch(
  () => props.modelValue,
  (val) => syncFromProp(val)
)

function onInput() {
  emit('update:modelValue', editorRef.value?.innerHTML || '')
  updateBoxRect()
}

function exec(cmd, value = null) {
  editorRef.value?.focus()
  document.execCommand(cmd, false, value)
  onInput()
}

function openImageModal() {
  const sel = window.getSelection()
  if (sel && sel.rangeCount > 0 && editorRef.value?.contains(sel.anchorNode)) {
    savedRange = sel.getRangeAt(0).cloneRange()
  } else {
    savedRange = null
  }
  showImageModal.value = true
}

function insertUploadedImage(url) {
  editorRef.value?.focus()
  if (savedRange) {
    const sel = window.getSelection()
    sel.removeAllRanges()
    sel.addRange(savedRange)
  }
  document.execCommand(
    'insertHTML',
    false,
    `<p><img src="${url}" alt="Gambar soal" style="max-width:100%;border-radius:8px;" /></p>`
  )
  onInput()
}

function clearSelectedImg() {
  selectedImg.value = null
}

function updateBoxRect() {
  if (!selectedImg.value || !wrapperRef.value) return
  if (!editorRef.value?.contains(selectedImg.value)) {
    selectedImg.value = null
    return
  }
  const wrapRect = wrapperRef.value.getBoundingClientRect()
  const imgRect = selectedImg.value.getBoundingClientRect()
  boxRect.value = {
    top: imgRect.top - wrapRect.top,
    left: imgRect.left - wrapRect.left,
    width: imgRect.width,
    height: imgRect.height,
  }
}

function onEditorClick(e) {
  if (e.target && e.target.tagName === 'IMG') {
    selectedImg.value = e.target
    updateBoxRect()
  } else {
    clearSelectedImg()
  }
}

function startResize(mode, e) {
  if (!selectedImg.value) return
  e.preventDefault()
  e.stopPropagation()
  resizeMode = mode
  startPointer = { x: e.clientX, y: e.clientY }
  const rect = selectedImg.value.getBoundingClientRect()
  startSize = { w: rect.width, h: rect.height }
}

function onResizeMove(e) {
  if (!resizeMode || !selectedImg.value) return
  const dx = e.clientX - startPointer.x
  const dy = e.clientY - startPointer.y

  if (resizeMode === 'e' || resizeMode === 'se') {
    const newW = Math.max(40, Math.round(startSize.w + dx))
    selectedImg.value.style.width = `${newW}px`
    if (resizeMode === 'e' && !selectedImg.value.style.height) {
      selectedImg.value.style.height = 'auto'
    }
  }
  if (resizeMode === 's' || resizeMode === 'se') {
    const newH = Math.max(40, Math.round(startSize.h + dy))
    selectedImg.value.style.height = `${newH}px`
  }

  updateBoxRect()
}

function onResizeEnd() {
  if (!resizeMode) return
  resizeMode = null
  onInput()
}

function resetImageSize() {
  if (!selectedImg.value) return
  selectedImg.value.style.width = ''
  selectedImg.value.style.height = ''
  updateBoxRect()
  onInput()
}
</script>

<template>
  <div ref="wrapperRef" class="wysiwyg-wrapper">
    <div class="wysiwyg-toolbar buttons are-small mb-1">
      <b-button type="is-light" icon-left="format-bold" title="Tebal" @click="exec('bold')" />
      <b-button type="is-light" icon-left="format-italic" title="Miring" @click="exec('italic')" />
      <b-button
        type="is-light"
        icon-left="format-underline"
        title="Garis Bawah"
        @click="exec('underline')"
      />
      <b-button
        type="is-light"
        icon-left="format-list-bulleted"
        title="Daftar Poin"
        @click="exec('insertUnorderedList')"
      />
      <b-button
        type="is-light"
        icon-left="format-list-numbered"
        title="Daftar Angka"
        @click="exec('insertOrderedList')"
      />
      <b-button
        type="is-light"
        icon-left="format-align-left"
        title="Rata Kiri"
        @click="exec('justifyLeft')"
      />
      <b-button
        type="is-light"
        icon-left="format-align-center"
        title="Rata Tengah"
        @click="exec('justifyCenter')"
      />
      <b-button
        type="is-light"
        icon-left="format-clear"
        title="Hapus Format"
        @click="exec('removeFormat')"
      />
      <b-button
        type="is-primary"
        outlined
        icon-left="image-plus"
        title="Sisipkan Gambar (Crop & Compress)"
        @click="openImageModal"
      />
    </div>

    <div
      ref="editorRef"
      class="wysiwyg-editor textarea"
      contenteditable="true"
      :data-placeholder="placeholder"
      @input="onInput"
      @click="onEditorClick"
      @scroll="updateBoxRect"
    />

    <!-- Image Resize Overlay -->
    <div
      v-if="selectedImg"
      class="img-resize-overlay"
      :style="{
        top: `${boxRect.top}px`,
        left: `${boxRect.left}px`,
        width: `${boxRect.width}px`,
        height: `${boxRect.height}px`,
      }"
    >
      <div class="img-size-badge">
        {{ Math.round(boxRect.width) }} &times; {{ Math.round(boxRect.height) }} px
        <a class="ml-2 has-text-warning" @click.stop="resetImageSize">Reset</a>
      </div>
      <div
        class="resize-handle resize-e"
        title="Seret untuk ubah lebar"
        @mousedown="startResize('e', $event)"
      />
      <div
        class="resize-handle resize-s"
        title="Seret untuk ubah tinggi"
        @mousedown="startResize('s', $event)"
      />
      <div
        class="resize-handle resize-se"
        title="Seret untuk ubah lebar & tinggi"
        @mousedown="startResize('se', $event)"
      />
    </div>

    <ImageCropUploadModal v-model="showImageModal" @uploaded="insertUploadedImage" />
  </div>
</template>

<style scoped>
.wysiwyg-wrapper {
  position: relative;
}

.wysiwyg-toolbar {
  background: #f8f9fa;
  padding: 6px;
  border: 1px solid #dbdbdb;
  border-bottom: none;
  border-radius: 6px 6px 0 0;
}

.wysiwyg-editor {
  min-height: 130px;
  max-height: none;
  overflow: visible;
  border-radius: 0 0 6px 6px;
  height: auto;
  line-height: 1.5;
}

.wysiwyg-editor:empty::before {
  content: attr(data-placeholder);
  color: #9ca3af;
  pointer-events: none;
}

.wysiwyg-editor :deep(img) {
  cursor: pointer;
}

.img-resize-overlay {
  position: absolute;
  border: 2px dashed #7957d5;
  pointer-events: none;
  box-sizing: border-box;
  z-index: 5;
}

.img-size-badge {
  position: absolute;
  top: -24px;
  left: 0;
  background: rgba(24, 24, 27, 0.85);
  color: #fff;
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  pointer-events: auto;
  white-space: nowrap;
}

.resize-handle {
  position: absolute;
  background: #7957d5;
  border: 1.5px solid #fff;
  pointer-events: auto;
}

.resize-e {
  top: 50%;
  right: -5px;
  width: 10px;
  height: 24px;
  transform: translateY(-50%);
  cursor: ew-resize;
  border-radius: 4px;
}

.resize-s {
  left: 50%;
  bottom: -5px;
  width: 24px;
  height: 10px;
  transform: translateX(-50%);
  cursor: ns-resize;
  border-radius: 4px;
}

.resize-se {
  right: -6px;
  bottom: -6px;
  width: 12px;
  height: 12px;
  cursor: nwse-resize;
  border-radius: 3px;
}
</style>
