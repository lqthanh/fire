import { Center, Stack, Text, Title } from '@mantine/core';
import { type ErrorComponentProps } from '@tanstack/react-router';
import { ErrorState } from '../components/error-state';
import { ButtonLink } from '../components/links';

/** Shown when a page throws while rendering (a bug), instead of a blank screen. */
export function RouteError({ error, reset }: ErrorComponentProps) {
  return (
    <ErrorState
      error={error}
      title="This page failed to load"
      onRetry={reset}
    />
  );
}

export function NotFound() {
  return (
    <Center py="xl">
      <Stack align="center">
        <Title order={3}>Page not found</Title>
        <Text c="dimmed">The page you asked for doesn't exist.</Text>
        <ButtonLink to="/rules">Go to rules</ButtonLink>
      </Stack>
    </Center>
  );
}
