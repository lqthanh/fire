import { RouterProvider } from '@tanstack/react-router';
import type { UserManager } from 'oidc-client-ts';
import { useState } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { AuthProvider } from 'react-oidc-context';
import { safeReturnPath } from '../api/client';
import { createQueryClient } from '../api/query-client';
import { AuthGate } from '../auth/auth-gate';
import { ErrorState } from '../components/error-state';
import { createAppRouter } from './router';
import { AppProviders } from './providers';

export function App({ userManager }: { userManager: UserManager }) {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(() => createAppRouter(queryClient));

  return (
    <AppProviders queryClient={queryClient}>
      <ErrorBoundary
        fallbackRender={({ error, resetErrorBoundary }) => (
          <ErrorState
            error={error}
            title="The app crashed"
            onRetry={resetErrorBoundary}
          />
        )}
      >
        <AuthProvider
          userManager={userManager}
          onSigninCallback={(user) => {
            // Drop ?code=&state= and return to the page the user asked for.
            window.history.replaceState(
              {},
              document.title,
              safeReturnPath(user?.state),
            );
          }}
          onRemoveUser={() => queryClient.clear()}
        >
          <AuthGate>
            <RouterProvider router={router} />
          </AuthGate>
        </AuthProvider>
      </ErrorBoundary>
    </AppProviders>
  );
}
