<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { getCurrentInstance } from 'vue'
import { APP_NAME } from '@/lib/padi'

const router = useRouter()
const auth = useAuthStore()
const app = getCurrentInstance()

async function handleLogout() {
  await auth.logout()
  app?.proxy?.$buefy?.toast.open({
    message: 'Signed out successfully',
    type: 'is-info',
  })
  router.push('/')
}
</script>

<template>
  <div class="quislive-shell">
    <b-navbar type="is-primary" shadow>
      <template #brand>
        <b-navbar-item tag="router-link" :to="{ name: 'home' }">
          <img src="/logo.svg" alt="QuisLive" class="mr-2" style="height: 28px; width: 28px" />
          <strong class="is-size-5">{{ APP_NAME }}</strong>
        </b-navbar-item>
      </template>

      <template #start>
        <b-navbar-item tag="router-link" :to="{ name: 'home' }">
          Join Quiz
        </b-navbar-item>
        <b-navbar-item
          v-if="auth.isAuthenticated"
          tag="router-link"
          :to="{ name: 'host-dashboard' }"
        >
          Host Dashboard
        </b-navbar-item>
      </template>

      <template #end>
        <b-navbar-item tag="div">
          <div class="buttons">
            <template v-if="auth.isAuthenticated">
              <span class="tag is-light is-medium mr-2">
                <b-icon icon="account" size="is-small" class="mr-1" />
                {{ auth.user?.name || auth.user?.email }}
              </span>
              <b-button
                type="is-light"
                rounded
                outlined
                size="is-small"
                icon-left="logout"
                @click="handleLogout"
              >
                Sign Out
              </b-button>
            </template>
            <template v-else>
              <b-button
                tag="router-link"
                :to="{ name: 'auth' }"
                type="is-warning"
                rounded
                icon-left="login"
                class="has-text-weight-semibold"
              >
                Host Login
              </b-button>
            </template>
          </div>
        </b-navbar-item>
      </template>
    </b-navbar>

    <main class="section py-4 px-3">
      <div class="container">
        <router-view />
      </div>
    </main>
  </div>
</template>

<style>
.quislive-shell {
  min-height: 100vh;
  background: linear-gradient(135deg, #f3f0ff 0%, #eef2ff 50%, #f8fafc 100%);
}

.quislive-shell .box {
  border-radius: 16px;
  box-shadow: 0 10px 30px rgba(70, 50, 140, 0.08);
  border: 1px solid rgba(121, 87, 213, 0.1);
}

.quislive-shell .navbar.is-primary {
  background: linear-gradient(90deg, #5b21b6 0%, #7957d5 100%);
}
</style>
