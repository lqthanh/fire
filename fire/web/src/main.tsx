import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/app';
import { configureApiClient } from './api/client';
import { createUserManager } from './auth/user-manager';
import { loadConfig } from './config';

const root = createRoot(document.getElementById('root')!);

try {
  const config = loadConfig();
  const userManager = createUserManager(config);
  configureApiClient(config.apiUrl, userManager);
  root.render(
    <StrictMode>
      <App userManager={userManager} />
    </StrictMode>,
  );
} catch (error) {
  // Bad configuration: say so plainly (as text, never as HTML).
  const message = document.createElement('pre');
  message.textContent = error instanceof Error ? error.message : String(error);
  document.getElementById('root')!.replaceChildren(message);
}
