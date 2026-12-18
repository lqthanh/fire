import {
  Anchor,
  Badge,
  Button,
  Group,
  Paper,
  Select,
  Switch,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import { useDebouncedCallback } from '@mantine/hooks';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { RuleAddress } from '../../api/generated';
import {
  getRuleOptions,
  listRuleAddressesOptions,
} from '../../api/generated/@tanstack/react-query.gen';
import { usePermissions } from '../../auth/permissions';
import { SortableTh, TablePagination } from '../../components/data-table';
import { PageHeader } from '../../components/page-header';
import { QueryState } from '../../components/query-state';
import { AddressActions, KIND_LABELS } from './address-actions';
import { AddressFormModal, RulePicker } from './address-form-modal';
import { oneOf } from '../../lib/one-of';
import type { AddressesSearch } from './addresses-search';
import { AnchorLink } from '../../components/links';

export function AddressesPage({ search }: { search: AddressesSearch }) {
  const navigate = useNavigate({ from: '/addresses' });
  const { canRegisterAddresses } = usePermissions();
  const [editing, setEditing] = useState<{ address?: RuleAddress } | null>(
    null,
  );
  const addresses = useQuery({
    ...listRuleAddressesOptions({
      query: {
        page: search.page,
        limit: search.limit,
        sort: search.sort || '-createdOn',
        search: search.search,
        side: search.side,
        mine: search.mine ? 'true' : undefined,
        ruleId: search.ruleId,
      },
    }),
    placeholderData: keepPreviousData,
  });
  const setSearch = (change: Partial<AddressesSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, page: 1, ...change }) });
  const onSort = (sort: string) => setSearch({ sort: sort || undefined });
  const setText = useDebouncedCallback(
    (text: string) => setSearch({ search: text.trim() || undefined }),
    300,
  );

  return (
    <>
      <PageHeader
        title="IP addresses"
        description="Addresses registered in the Scope of the rules"
        actions={
          canRegisterAddresses && (
            <Button
              leftSection={<IconPlus size={16} />}
              onClick={() => setEditing({})}
            >
              Add IP address
            </Button>
          )
        }
      />
      <Paper withBorder p="md">
        <Group mb="md">
          <TextInput
            aria-label="Search addresses"
            placeholder="Search addresses"
            leftSection={<IconSearch size={16} />}
            defaultValue={search.search ?? ''}
            onChange={(event) => setText(event.currentTarget.value)}
            maxLength={100}
          />
          {search.ruleId ? (
            <RuleFilterChip
              ruleId={search.ruleId}
              onClear={() => setSearch({ ruleId: undefined })}
            />
          ) : (
            <RulePicker
              value=""
              onChange={(ruleId) => setSearch({ ruleId: ruleId || undefined })}
            />
          )}
          <Select
            aria-label="Side"
            placeholder="Local and remote"
            data={[
              { value: 'remote', label: 'Remote' },
              { value: 'local', label: 'Local' },
            ]}
            value={search.side ?? null}
            onChange={(value) =>
              setSearch({
                side: oneOf(value, ['local', 'remote']),
              })
            }
            clearable
          />
          <Switch
            label="Only mine"
            checked={search.mine === true}
            onChange={(event) =>
              setSearch({
                mine: event.currentTarget.checked || undefined,
              })
            }
          />
        </Group>
        <QueryState query={addresses}>
          {(page) => (
            <>
              <Table.ScrollContainer minWidth={700}>
                <Table striped highlightOnHover verticalSpacing="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <SortableTh
                        field="address"
                        sort={search.sort}
                        onSort={onSort}
                      >
                        Address
                      </SortableTh>
                      <Table.Th>Type</Table.Th>
                      <SortableTh
                        field="side"
                        sort={search.sort}
                        onSort={onSort}
                      >
                        Side
                      </SortableTh>
                      <Table.Th>Rule</Table.Th>
                      <Table.Th>Registered by</Table.Th>
                      <SortableTh
                        field="createdOn"
                        sort={search.sort}
                        onSort={onSort}
                      >
                        Added
                      </SortableTh>
                      <Table.Th w={90} aria-label="Actions" />
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {page.items.length === 0 && (
                      <Table.Tr>
                        <Table.Td colSpan={7}>
                          <Text c="dimmed" ta="center" py="lg">
                            No addresses match.
                          </Text>
                        </Table.Td>
                      </Table.Tr>
                    )}
                    {page.items.map((address) => (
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
                          {address.side === 'local' ? 'Local' : 'Remote'}
                        </Table.Td>
                        <Table.Td>
                          <AnchorLink
                            to="/rules/$ruleId"
                            params={{ ruleId: address.ruleId }}
                            size="sm"
                          >
                            {address.ruleDisplayName ?? address.ruleId}
                          </AnchorLink>
                        </Table.Td>
                        <Table.Td>
                          {address.createdBy?.displayName ??
                            address.createdBy?.username ??
                            '—'}
                        </Table.Td>
                        <Table.Td>
                          {new Date(address.createdOn).toLocaleString()}
                        </Table.Td>
                        <Table.Td>
                          <AddressActions
                            address={address}
                            onEdit={() => setEditing({ address })}
                          />
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
              <TablePagination
                page={page.page}
                limit={page.limit}
                total={page.total}
                onChange={(change) =>
                  void navigate({ search: (prev) => ({ ...prev, ...change }) })
                }
              />
            </>
          )}
        </QueryState>
      </Paper>
      <AddressFormModal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        address={editing?.address}
        ruleId={editing?.address ? undefined : search.ruleId}
      />
    </>
  );
}

function RuleFilterChip({
  ruleId,
  onClear,
}: {
  ruleId: string;
  onClear: () => void;
}) {
  const rule = useQuery({
    ...getRuleOptions({ path: { id: ruleId } }),
    meta: { silent: true },
  });
  return (
    <Badge
      size="lg"
      variant="light"
      rightSection={
        <Anchor
          component="button"
          type="button"
          size="xs"
          onClick={onClear}
          aria-label="Clear rule filter"
        >
          ✕
        </Anchor>
      }
    >
      Rule: {rule.data?.displayName ?? '…'}
    </Badge>
  );
}
