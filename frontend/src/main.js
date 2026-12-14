import { createApp } from 'vue'
import { createPinia } from 'pinia'
import Buefy from '@ntohq/buefy-next'
import '@ntohq/buefy-next/dist/buefy.css'
import '@mdi/font/css/materialdesignicons.css'

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(Buefy, {
  defaultIconPack: 'mdi',
})

app.mount('#app')
