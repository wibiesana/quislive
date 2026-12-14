import PadiBase from 'padibase'

export const APP_NAME = import.meta.env?.VITE_APP_NAME || 'QuisLive'

const rawApiUrl = import.meta.env?.VITE_APP_API_URL || 'http://127.0.0.1:8085'
const resolvedApiUrl =
  rawApiUrl === './' || rawApiUrl === '/'
    ? typeof window !== 'undefined'
      ? window.location.origin
      : ''
    : rawApiUrl

export const padi = new PadiBase(resolvedApiUrl)

/**
 * Unwrap PadiBase RESPONSE_FORMAT=full envelopes cleanly
 * while staying compatible with raw responses.
 */
export function unwrapItem(res) {
  if (res && typeof res === 'object' && 'item' in res) {
    return res.item
  }
  return res
}

export function unwrapItems(res) {
  if (res && typeof res === 'object') {
    if (Array.isArray(res.items)) return res.items
    if (Array.isArray(res.item)) return res.item
  }
  return Array.isArray(res) ? res : []
}

export function extractErrorMessage(err, fallback = 'Something went wrong') {
  return (
    err?.data?.message ||
    err?.response?.message ||
    err?.message ||
    fallback
  )
}

export default padi
