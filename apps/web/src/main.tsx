import './styles/base.css';
import './styles/fresh.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import { createI18n } from './i18n';
import { detectLanguage } from './i18n/language';
import { followSystemColorScheme } from './lib/color-scheme';

followSystemColorScheme();
const i18n = await createI18n(detectLanguage(navigator.languages));

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
createRoot(root).render(
  <StrictMode>
    <App i18n={i18n} />
  </StrictMode>,
);
