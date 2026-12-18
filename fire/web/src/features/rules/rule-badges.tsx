import { Badge } from '@mantine/core';
import type { Rule } from '../../api/generated';

export function ActionBadge({ action }: { action: Rule['action'] }) {
  return (
    <Badge color={action === 'allow' ? 'green' : 'red'} variant="light">
      {action === 'allow' ? 'Allow' : 'Block'}
    </Badge>
  );
}

export function DirectionBadge({
  direction,
}: {
  direction: Rule['direction'];
}) {
  return (
    <Badge
      color={direction === 'inbound' ? 'blue' : 'violet'}
      variant="outline"
    >
      {direction === 'inbound' ? 'Inbound' : 'Outbound'}
    </Badge>
  );
}

export function EnabledBadge({ enabled }: { enabled: boolean }) {
  return (
    <Badge color={enabled ? 'teal' : 'gray'} variant="dot">
      {enabled ? 'Enabled' : 'Disabled'}
    </Badge>
  );
}
