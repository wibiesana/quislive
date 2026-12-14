<script setup>
import { ref, getCurrentInstance } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { extractErrorMessage } from '@/lib/padi'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const app = getCurrentInstance()

const activeTab = ref(0)
const loading = ref(false)

const loginForm = ref({ identity: '', password: '' })
const registerForm = ref({
  name: '',
  email: '',
  password: '',
  passwordConfirm: '',
})

function redirectAfterAuth() {
  const redirect = route.query.redirect
  router.push(typeof redirect === 'string' && redirect ? redirect : { name: 'host-dashboard' })
}

async function handleLogin() {
  loading.value = true
  try {
    await auth.login(loginForm.value.identity, loginForm.value.password)
    app?.proxy?.$buefy?.toast.open({ message: 'Login berhasil!', type: 'is-success' })
    redirectAfterAuth()
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Email atau password salah'),
      type: 'is-danger',
    })
  } finally {
    loading.value = false
  }
}

async function handleRegister() {
  if (registerForm.value.password !== registerForm.value.passwordConfirm) {
    app?.proxy?.$buefy?.toast.open({
      message: 'Konfirmasi password tidak cocok',
      type: 'is-warning',
    })
    return
  }

  loading.value = true
  try {
    await auth.register(registerForm.value)
    app?.proxy?.$buefy?.toast.open({ message: 'Akun berhasil dibuat!', type: 'is-success' })
    redirectAfterAuth()
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Gagal mendaftar'),
      type: 'is-danger',
    })
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="columns is-centered mt-5">
    <div class="column is-5-desktop is-7-tablet">
      <div class="box p-5">
        <h1 class="title is-4 has-text-centered">Akun Host Kuis</h1>

        <b-tabs v-model="activeTab" expanded type="is-boxed">
          <b-tab-item label="Masuk">
            <form @submit.prevent="handleLogin">
              <b-field label="Email atau Username">
                <b-input
                  v-model="loginForm.identity"
                  type="text"
                  placeholder="host@example.com"
                  required
                />
              </b-field>
              <b-field label="Password">
                <b-input
                  v-model="loginForm.password"
                  type="password"
                  password-reveal
                  required
                />
              </b-field>
              <b-button
                native-type="submit"
                type="is-primary"
                expanded
                :loading="loading"
                class="mt-4"
              >
                Masuk
              </b-button>
            </form>
          </b-tab-item>

          <b-tab-item label="Daftar">
            <form @submit.prevent="handleRegister">
              <b-field label="Nama Lengkap">
                <b-input v-model="registerForm.name" placeholder="Nama Host" required />
              </b-field>
              <b-field label="Email">
                <b-input
                  v-model="registerForm.email"
                  type="email"
                  placeholder="host@example.com"
                  required
                />
              </b-field>
              <b-field label="Password">
                <b-input
                  v-model="registerForm.password"
                  type="password"
                  password-reveal
                  minlength="8"
                  required
                />
              </b-field>
              <b-field label="Konfirmasi Password">
                <b-input
                  v-model="registerForm.passwordConfirm"
                  type="password"
                  password-reveal
                  minlength="8"
                  required
                />
              </b-field>
              <b-button
                native-type="submit"
                type="is-primary"
                expanded
                :loading="loading"
                class="mt-4"
              >
                Daftar & Masuk
              </b-button>
            </form>
          </b-tab-item>
        </b-tabs>
      </div>
    </div>
  </div>
</template>
