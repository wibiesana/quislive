import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

import HomeView from '@/views/HomeView.vue'
import AuthView from '@/views/AuthView.vue'
import HostDashboardView from '@/views/HostDashboardView.vue'
import QuizBuilderView from '@/views/QuizBuilderView.vue'
import HostLiveView from '@/views/HostLiveView.vue'
import PlayQuizView from '@/views/PlayQuizView.vue'
import ProfileView from '@/views/ProfileView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/auth', name: 'auth', component: AuthView },
    {
      path: '/host',
      name: 'host-dashboard',
      component: HostDashboardView,
      meta: { requiresAuth: true },
    },
    {
      path: '/host/quiz/:id',
      name: 'quiz-builder',
      component: QuizBuilderView,
      meta: { requiresAuth: true },
    },
    {
      path: '/host/live/:id',
      name: 'host-live',
      component: HostLiveView,
      meta: { requiresAuth: true },
    },
    {
      path: '/play/:quizId',
      name: 'play-quiz',
      component: PlayQuizView,
    },
    {
      path: '/profile',
      name: 'profile',
      component: ProfileView,
      meta: { requiresAuth: true },
    },
  ],
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'auth', query: { redirect: to.fullPath } }
  }
  return true
})

export default router
