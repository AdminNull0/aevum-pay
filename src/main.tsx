import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './web/styles/tokens.css';
import './web/styles/app.css';
import { App } from './web/App';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root mount element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
