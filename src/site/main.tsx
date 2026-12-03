import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/site.css';
import './site-extra.css';
import SiteApp from './SiteApp';

const el = document.getElementById('root');
if (el) {
  createRoot(el).render(
    <StrictMode>
      <SiteApp />
    </StrictMode>,
  );
}
