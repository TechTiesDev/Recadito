import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { registerRecaditoFrontendModules } from './modules/recadito/RecaditoModules';

import './styles/variables.css';
import './styles/reset.css';
import './styles/components.css';
import './styles/utilities.css';

registerRecaditoFrontendModules();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
