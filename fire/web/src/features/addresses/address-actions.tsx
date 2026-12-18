import { ActionIcon, Group, Tooltip } from '@mantine/core';
import { IconPencil, IconTrash } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import type { RuleAddress } from '../../api/generated';
import { deleteRuleAddressMutation } from '../../api/generated/@tanstack/react-query.gen';
import { usePermissions } from '../../auth/permissions';
import { confirm } from '../../components/confirm';
import { useApiMutation } from '../../lib/use-api-mutation';
import { invalidateAddresses } from './address-queries';

/** Edit and delete buttons, shown only to who may use them. */
export function AddressActions({
  address,
  onEdit,
}: {
  address: RuleAddress;
  onEdit: () => void;
}) {
  const queryClient = useQueryClient();
  const { canChangeAddress } = usePermissions();
  const remove = useApiMutation(deleteRuleAddressMutation(), {
    success: 'Address removed',
  });
  if (!canChangeAddress(address)) return null;

  async function onDelete() {
    const ok = await confirm({
      title: 'Remove IP address',
      message: `Remove ${address.address} (${address.side}) from the rule?`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    remove.mutate(
      {
        path: { id: address.id },
        headers: { 'If-Match': `"${address.version}"` },
      },
      { onSettled: () => void invalidateAddresses(queryClient) },
    );
  }

  return (
    <Group gap={4} wrap="nowrap" justify="flex-end">
      <Tooltip label="Edit">
        <ActionIcon
          variant="subtle"
          aria-label={`Edit ${address.address}`}
          onClick={onEdit}
        >
          <IconPencil size={16} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Remove">
        <ActionIcon
          variant="subtle"
          color="red"
          aria-label={`Remove ${address.address}`}
          loading={remove.isPending}
          onClick={() => void onDelete()}
        >
          <IconTrash size={16} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

export const KIND_LABELS: Record<RuleAddress['kind'], string> = {
  ip: 'IP',
  subnet: 'Subnet',
  range: 'Range',
  keyword: 'Keyword',
};
