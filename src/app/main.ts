import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import '@/styles/tokens.css'
import '@/styles/components.css'
import '@/styles/workspace.css'

import { installLanguage } from '@/services/language'

const pinia = createPinia()
const app = createApp(App).use(pinia)
installLanguage(pinia)
app.mount('#app')
