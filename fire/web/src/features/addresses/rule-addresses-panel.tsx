import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  SimpleGrid,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { Rule, RuleAddress } from '../../api/generated';
import { listRuleAddressesOptions } from '../../api/generated/@tanstack/react-query.gen';
import { usePermissions } from '../../auth/permissions';
import { QueryState } from '../../components/query-state';
import { AddressActions, KIND_LABELS } from './address-actions';
import { AddressFormModal } from './address-form-modal';

type Side = RuleAddress['side'];

/** The Scope tab of a rule: its local and remote addresses. */
export function RuleAddressesPanel({ rule }: { rule: Rule }) {
  const addresses = useQuery(
    listRuleAddressesOptions({
      query: { ruleId: rule.id, limit: 100, sort: 'address' },
    }),
  );
  const [editing, setEditing] = useState<{
    address?: RuleAddress;
    side: Side;
  } | null>(null);

  return (
    <>
      <QueryState query={addresses}>
        {(page) => (
          <SimpleGrid cols={{ base: 1, md: 2 }}>
            {(['local', 'remote'] as const).map((side) => (
              <SideCard
                key={side}
                side={side}
                mode={
                  side === 'local'
                    ? rule.localAddressMode
                    : rule.remoteAddressMode
                }
                addresses={page.items.filter(
                  (address) => address.side === side,
                )}
                onAdd={() => setEditing({ side })}
                onEdit={(address) => setEditing({ address, side })}
              />
            ))}
          </SimpleGrid>
        )}
      </QueryState>
      <AddressFormModal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        address={editing?.address}
        ruleId={rule.id}
        defaultSide={editing?.side}
      />
    </>
  );
}

interface SideCardProps {
  side: Side;
  mode: Rule['localAddressMode'];
  addresses: RuleAddress[];
  onAdd: () => void;
  onEdit: (address: RuleAddress) => void;
}

function SideCard({ side, mode, addresses, onAdd, onEdit }: SideCardProps) {
  const { canRegisterAddresses } = usePermissions();
  const title = side === 'local' ? 'Local IP addresses' : 'Remote IP addresses';
  return (
    <Paper withBorder p="md" aria-label={title} component="section">
      <Group justify="space-between" mb="sm">
        <Title order={4}>{title}</Title>
        {mode === 'specific' && canRegisterAddresses && (
          <Button
            size="xs"
            variant="light"
            leftSection={<IconPlus size={14} />}
            onClick={onAdd}
          >
            Add
          </Button>
        )}
      </Group>
      {mode === 'any' ? (
        <Text c="dimmed" size="sm">
          Any IP address
        </Text>
      ) : addresses.length === 0 ? (
        <Alert color="yellow" variant="light">
          No addresses yet: Windows would treat this side as "Any".
        </Alert>
      ) : (
        <Table verticalSpacing={6}>
          <Table.Tbody>
            {addresses.map((address) => (
              <Table.Tr key={address.id}>
                <Table.Td>
                  <Text ff="monospace" size="sm">
                    {address.address}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Badge variant="light" color="gray" size="sm">
                    {KIND_LABELS[address.kind]}
                  </Badge>
                </Table.Td>
                <Table.Td>
                  <Text size="xs" c="dimmed">
                    {address.createdBy?.displayName ??
                      address.createdBy?.username ??
                      ''}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <AddressActions
                    address={address}
                    onEdit={() => onEdit(address)}
                  />
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  );
}
