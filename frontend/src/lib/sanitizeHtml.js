const ALLOWED_TAGS = new Set([
  'P',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'UL',
  'OL',
  'LI',
  'H1',
  'H2',
  'H3',
  'H4',
  'BLOCKQUOTE',
  'CODE',
  'PRE',
  'DIV',
  'SPAN',
  'IMG',
])

/**
 * Lightweight client-side HTML sanitizer for WYSIWYG question content.
 */
export function sanitizeQuestionHtml(html) {
  if (!html || typeof html !== 'string') return ''
  if (typeof DOMParser === 'undefined') return html

  const doc = new DOMParser().parseFromString(html, 'text/html')

  function cleanNode(node) {
    const children = Array.from(node.childNodes)
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!ALLOWED_TAGS.has(child.tagName)) {
          const text = document.createTextNode(child.textContent || '')
          node.replaceChild(text, child)
          continue
        }
        // Strip unsafe attributes
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase()
          const val = attr.value.trim()
          if (name.startsWith('on')) {
            child.removeAttribute(attr.name)
            continue
          }
          if (child.tagName === 'IMG' && (name === 'src' || name === 'alt' || name === 'style')) {
            if (name === 'src' && !/^(https?:\/\/|\/|data:image\/)/i.test(val)) {
              child.removeAttribute(attr.name)
            }
            continue
          }
          if (name === 'style') continue
          child.removeAttribute(attr.name)
        }
        if (child.tagName === 'IMG') {
          child.style.maxWidth = '100%'
          child.style.borderRadius = '8px'
        }
        cleanNode(child)
      }
    }
  }

  cleanNode(doc.body)
  return doc.body.innerHTML
}
