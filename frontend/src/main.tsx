import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from '@/App';
import { ThemeProvider } from '@/components/shared/ThemeProvider';
import { AdminChatWidget } from '@/components/dashboard/AdminChatWidget';
import '@/components/pwa/pwaInstall'; // start listening for the browser's install signal early
import { OfflineBanner } from '@/components/pwa/OfflineBanner';
import { PwaUpdatePrompt } from '@/components/pwa/PwaUpdatePrompt';
import './globals.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />
        <AdminChatWidget />
        <OfflineBanner />
        <PwaUpdatePrompt />
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
