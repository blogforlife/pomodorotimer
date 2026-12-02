import { createApp } from 'vue';
import './index.css';
import App from './App.vue';
import { applyThemeFromConfig } from './theme';

void applyThemeFromConfig();
createApp(App).mount('#app');
