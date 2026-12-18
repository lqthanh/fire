import {
  ActionIcon,
  Group,
  Paper,
  Select,
  Table,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { useDebouncedCallback } from '@mantine/hooks';
import { IconPlus, IconSearch, IconTrash } from '@tabler/icons-react';
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { Rule } from '../../api/generated';
import {
  deleteRuleMutation,
  listRulesOptions,
  listRulesQueryKey,
} from '../../api/generated/@tanstack/react-query.gen';
import { usePermissions } from '../../auth/permissions';
import { confirm } from '../../components/confirm';
import { SortableTh, TablePagination } from '../../components/data-table';
import { PageHeader } from '../../components/page-header';
import { QueryState } from '../../components/query-state';
import { oneOf } from '../../lib/one-of';
import { useApiMutation } from '../../lib/use-api-mutation';
import { ActionBadge, DirectionBadge, EnabledBadge } from './rule-badges';
import { toListRulesQuery, type RulesSearch } from './rules-search';
import { listOrAny } from './rule-options';
import { AnchorLink, ButtonLink } from '../../components/links';

interface RulesPageProps {
  search: RulesSearch;
}

export function RulesPage({ search }: RulesPageProps) {
  const navigate = useNavigate({ from: '/rules' });
  const queryClient = useQueryClient();
  const { canManageRules } = usePermissions();
  const rules = useQuery({
    ...listRulesOptions({ query: toListRulesQuery(search) }),
    placeholderData: keepPreviousData,
  });

  const setSearch = (change: Partial<RulesSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, page: 1, ...change }) });
  const setText = useDebouncedCallback(
    (text: string) => setSearch({ search: text || undefined }),
    300,
  );

  const remove = useApiMutation(deleteRuleMutation(), {
    success: 'Rule deleted',
    onVersionConflict: () =>
      void queryClient.invalidateQueries({ queryKey: listRulesQueryKey() }),
  });

  async function onDelete(rule: Rule) {
    const ok = await confirm({
      title: 'Delete rule',
      message: `Delete "${rule.displayName}" and its IP addresses? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    remove.mutate(
      { path: { id: rule.id }, headers: { 'If-Match': `"${rule.version}"` } },
      {
        onSettled: () =>
          void queryClient.invalidateQueries({ queryKey: listRulesQueryKey() }),
      },
    );
  }

  return (
    <>
      <PageHeader
        title="Firewall rules"
        description="Windows Firewall rules managed by FIRE"
        actions={
          canManageRules && (
            <ButtonLink to="/rules/new" leftSection={<IconPlus size={16} />}>
              New rule
            </ButtonLink>
          )
        }
      />
      <Paper withBorder p="md">
        <Group mb="md" grow preventGrowOverflow={false} wrap="wrap">
          <TextInput
            aria-label="Search by name"
            placeholder="Search by name"
            leftSection={<IconSearch size={16} />}
            defaultValue={search.search ?? ''}
            onChange={(event) => setText(event.currentTarget.value)}
            miw={220}
          />
          <Select
            aria-label="Direction"
            placeholder="All directions"
            data={[
              { value: 'inbound', label: 'Inbound' },
              { value: 'outbound', label: 'Outbound' },
            ]}
            value={search.direction ?? null}
            onChange={(value) =>
              setSearch({
                direction: oneOf(value, ['inbound', 'outbound']),
              })
            }
            clearable
          />
          <Select
            aria-label="Action"
            placeholder="All actions"
            data={[
              { value: 'allow', label: 'Allow' },
              { value: 'block', label: 'Block' },
            ]}
            value={search.action ?? null}
            onChange={(value) =>
              setSearch({
                action: oneOf(value, ['allow', 'block']),
              })
            }
            clearable
          />
          <Select
            aria-label="Status"
            placeholder="Enabled and disabled"
            data={[
              { value: 'true', label: 'Enabled' },
              { value: 'false', label: 'Disabled' },
            ]}
            value={search.enabled === undefined ? null : String(search.enabled)}
            onChange={(value) =>
              setSearch({
                enabled: value === null ? undefined : value === 'true',
              })
            }
            clearable
          />
        </Group>

        <QueryState query={rules}>
          {(page) => (
            <>
              <Table.ScrollContainer minWidth={760}>
                <Table striped highlightOnHover verticalSpacing="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <SortableTh
                        field="displayName"
                        sort={search.sort}
                        onSort={(sort) =>
                          setSearch({ sort: sort || undefined })
                        }
                      >
                        Name
                      </SortableTh>
                      <SortableTh
                        field="direction"
                        sort={search.sort}
                        onSort={(sort) =>
                          setSearch({ sort: sort || undefined })
                        }
                      >
                        Direction
                      </SortableTh>
                      <SortableTh
                        field="action"
                        sort={search.sort}
                        onSort={(sort) =>
                          setSearch({ sort: sort || undefined })
                        }
                      >
                        Action
                      </SortableTh>
                      <Table.Th>Protocol</Table.Th>
                      <Table.Th>Local ports</Table.Th>
                      <SortableTh
                        field="enabled"
                        sort={search.sort}
                        onSort={(sort) =>
                          setSearch({ sort: sort || undefined })
                        }
                      >
                        Status
                      </SortableTh>
                      {canManageRules && (
                        <Table.Th w={60} aria-label="Actions" />
                      )}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {page.items.length === 0 && (
                      <Table.Tr>
                        <Table.Td colSpan={7}>
                          <Text c="dimmed" ta="center" py="lg">
                            No rules match.
                          </Text>
                        </Table.Td>
                      </Table.Tr>
                    )}
                    {page.items.map((rule) => (
                      <Table.Tr key={rule.id}>
                        <Table.Td>
                          <AnchorLink
                            to="/rules/$ruleId"
                            params={{ ruleId: rule.id }}
                            fw={500}
                          >
                            {rule.displayName}
                          </AnchorLink>
                        </Table.Td>
                        <Table.Td>
                          <DirectionBadge direction={rule.direction} />
                        </Table.Td>
                        <Table.Td>
                          <ActionBadge action={rule.action} />
                        </Table.Td>
                        <Table.Td>
                          {rule.protocol === 'any'
                            ? 'Any'
                            : rule.protocol.toUpperCase()}
                        </Table.Td>
                        <Table.Td>
                          <Text size="sm" lineClamp={1}>
                            {listOrAny(rule.localPorts)}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <EnabledBadge enabled={rule.enabled} />
                        </Table.Td>
                        {canManageRules && (
                          <Table.Td>
                            <Tooltip label="Delete">
                              <ActionIcon
                                variant="subtle"
                                color="red"
                                aria-label={`Delete ${rule.displayName}`}
                                onClick={() => void onDelete(rule)}
                              >
                                <IconTrash size={16} />
                              </ActionIcon>
                            </Tooltip>
                          </Table.Td>
                        )}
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
    </>
  );
}
