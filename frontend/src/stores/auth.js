import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import padi from '@/lib/padi'

export const useAuthStore = defineStore('auth', () => {
  const token = ref(padi.authStore.token || '')
  const user = ref(padi.authStore.record || null)

  padi.authStore.onChange((newToken, newRecord) => {
    token.value = newToken || ''
    user.value = newRecord || null
  })

  const isAuthenticated = computed(() => Boolean(token.value && user.value?.id))

  async function login(identity, password) {
    const res = await padi.auth.login(identity, password)
    const payload = res?.item ?? res
    const nextToken = padi.authStore.token || payload?.token || ''
    const nextUser = padi.authStore.record || payload?.record || payload?.user || null

    if (nextToken && (!padi.authStore.token || !padi.authStore.record)) {
      padi.authStore.save(nextToken, nextUser)
    }

    token.value = nextToken
    user.value = nextUser
    return res
  }

  async function register({ name, email, password, passwordConfirm }) {
    await padi.auth.register({
      name,
      email,
      password,
      passwordConfirm,
    })
    return login(email, password)
  }

  async function updateProfile(data) {
    const res = await padi.auth.updateProfile(data)
    const unwrapped = res?.item?.user ?? res?.item?.record ?? res?.item ?? res
    const nextUser = unwrapped && unwrapped.id ? unwrapped : { ...(user.value || {}), ...data }
    if (token.value) {
      padi.authStore.save(token.value, nextUser)
    }
    user.value = nextUser
    return nextUser
  }

  async function changePassword(oldPassword, newPassword, passwordConfirm) {
    return padi.auth.changePassword(oldPassword, newPassword, passwordConfirm)
  }

  async function logout() {
    try {
      await padi.auth.logout()
    } finally {
      token.value = ''
      user.value = null
    }
  }

  return {
    token,
    user,
    isAuthenticated,
    login,
    register,
    updateProfile,
    changePassword,
    logout,
  }
})
