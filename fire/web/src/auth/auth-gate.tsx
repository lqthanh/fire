import { Button, Center, Stack, Text, Title } from '@mantine/core';
import { useEffect, useRef, type ReactNode } from 'react';
import { hasAuthParams, useAuth } from 'react-oidc-context';
import { currentPath } from '../api/client';
import { FullPageLoader } from '../components/full-page-loader';

/**
 * Renders its children only for a signed-in user. Anyone else is sent to
 * the Keycloak sign-in page, then back to the page they asked for.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  // One automatic redirect per page load; after that the user clicks.
  const triedSignIn = useRef(false);

  useEffect(() => {
    if (
      !hasAuthParams() &&
      !auth.isAuthenticated &&
      !auth.activeNavigator &&
      !auth.isLoading &&
      !auth.error &&
      !triedSignIn.current
    ) {
      triedSignIn.current = true;
      void auth.signinRedirect({ state: currentPath() });
    }
  }, [auth]);

  if (auth.error) {
    return (
      <Center h="100vh">
        <Stack align="center" maw={480}>
          <Title order={3}>Sign-in failed</Title>
          <Text c="dimmed" ta="center">
            {auth.error.message}
          </Text>
          <Button
            onClick={() => void auth.signinRedirect({ state: currentPath() })}
          >
            Sign in again
          </Button>
        </Stack>
      </Center>
    );
  }
  if (!auth.isAuthenticated) return <FullPageLoader label="Signing in…" />;
  return children;
}
