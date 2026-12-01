import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App.js';
import { applyTheme, getInitialTheme } from './features/dashboard/theme.js';
import './styles/globals.css';

applyTheme(getInitialTheme());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
