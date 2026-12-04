import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from '@/App';
import { ThemeProvider } from '@/components/shared/ThemeProvider';
import { AdminChatWidget } from '@/components/dashboard/AdminChatWidget';
import { InstallPrompt } from '@/components/pwa/InstallPrompt';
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
        <InstallPrompt />
        <PwaUpdatePrompt />
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
