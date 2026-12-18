import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { IconAlertTriangle, IconLock, IconSearch } from '@tabler/icons-react';
import { errorMessage, isApiError } from '../api/api-error';

interface ErrorStateProps {
  error: unknown;
  /** Shows a "Try again" button. */
  onRetry?: () => void;
  title?: string;
}

/** An error in place of content that failed to load. */
export function ErrorState({ error, onRetry, title }: ErrorStateProps) {
  const status = isApiError(error) ? error.status : undefined;
  const requestId = isApiError(error) ? error.requestId : null;
  const [icon, heading] =
    status === 404
      ? [<IconSearch key="i" />, 'Not found']
      : status === 403
        ? [<IconLock key="i" />, 'Access denied']
        : [<IconAlertTriangle key="i" />, 'Something went wrong'];

  return (
    <Alert
      color={status === 404 ? 'gray' : 'red'}
      icon={icon}
      title={title ?? heading}
      role="alert"
    >
      <Stack gap="xs">
        <Text size="sm" style={{ whiteSpace: 'pre-line' }}>
          {errorMessage(error)}
        </Text>
        {requestId && (
          <Text size="xs" c="dimmed">
            Request ID: {requestId}
          </Text>
        )}
        {onRetry && (!isApiError(error) || error.isTransient) && (
          <Group>
            <Button size="xs" variant="light" onClick={onRetry}>
              Try again
            </Button>
          </Group>
        )}
      </Stack>
    </Alert>
  );
}
