import {
  Button,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconPencil, IconTrash } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { Rule } from '../../api/generated';
import {
  deleteRuleMutation,
  getRuleOptions,
  listRulesQueryKey,
} from '../../api/generated/@tanstack/react-query.gen';
import { usePermissions } from '../../auth/permissions';
import { confirm } from '../../components/confirm';
import { PageHeader } from '../../components/page-header';
import { QueryState } from '../../components/query-state';
import { useApiMutation } from '../../lib/use-api-mutation';
import { RuleAddressesPanel } from '../addresses/rule-addresses-panel';
import { ActionBadge, DirectionBadge, EnabledBadge } from './rule-badges';
import {
  EDGE_TRAVERSAL_OPTIONS,
  INTERFACE_TYPE_OPTIONS,
  PROFILE_OPTIONS,
  labelOf,
  listOrAny,
} from './rule-options';
import { ButtonLink } from '../../components/links';

export function RuleDetailPage({ ruleId }: { ruleId: string }) {
  const rule = useQuery(getRuleOptions({ path: { id: ruleId } }));
  return (
    <QueryState query={rule}>
      {(loaded) => <RuleDetail rule={loaded} />}
    </QueryState>
  );
}

function RuleDetail({ rule }: { rule: Rule }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { canManageRules } = usePermissions();
  const remove = useApiMutation(deleteRuleMutation(), {
    success: 'Rule deleted',
  });

  async function onDelete() {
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
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: listRulesQueryKey() });
          void navigate({ to: '/rules' });
        },
      },
    );
  }

  return (
    <>
      <PageHeader
        title={rule.displayName}
        description={rule.description}
        breadcrumbs={[{ label: 'Firewall rules', to: '/rules' }]}
        actions={
          canManageRules && (
            <>
              <ButtonLink
                to="/rules/$ruleId/edit"
                params={{ ruleId: rule.id }}
                variant="default"
                leftSection={<IconPencil size={16} />}
              >
                Edit
              </ButtonLink>
              <Button
                color="red"
                variant="light"
                leftSection={<IconTrash size={16} />}
                loading={remove.isPending}
                onClick={() => void onDelete()}
              >
                Delete
              </Button>
            </>
          )
        }
      />
      <Group gap="xs" mb="md">
        <DirectionBadge direction={rule.direction} />
        <ActionBadge action={rule.action} />
        <EnabledBadge enabled={rule.enabled} />
      </Group>

      <SimpleGrid cols={{ base: 1, md: 3 }} mb="lg">
        <Section title="Programs and Services">
          <Field label="Program">{rule.program ?? 'All programs'}</Field>
          <Field label="Service">
            {rule.service ?? 'All programs and services'}
          </Field>
        </Section>
        <Section title="Protocols and Ports">
          <Field label="Protocol">
            {rule.protocol === 'any' ? 'Any' : rule.protocol.toUpperCase()}
          </Field>
          <Field label="Local ports">{listOrAny(rule.localPorts)}</Field>
          <Field label="Remote ports">{listOrAny(rule.remotePorts)}</Field>
          {rule.icmpTypes.length > 0 && (
            <Field label="ICMP types">{rule.icmpTypes.join(', ')}</Field>
          )}
        </Section>
        <Section title="Advanced">
          <Field label="Profiles">
            {listOrAny(rule.profiles, PROFILE_OPTIONS)}
          </Field>
          <Field label="Interface types">
            {listOrAny(rule.interfaceTypes, INTERFACE_TYPE_OPTIONS)}
          </Field>
          <Field label="Edge traversal">
            {labelOf(EDGE_TRAVERSAL_OPTIONS, rule.edgeTraversal)}
          </Field>
        </Section>
      </SimpleGrid>

      <Title order={3} mb="sm">
        Scope
      </Title>
      <RuleAddressesPanel rule={rule} />

      <Text size="xs" c="dimmed" mt="lg">
        Windows name FIRE-{rule.id} · version {rule.version} · created{' '}
        {new Date(rule.createdOn).toLocaleString()} by{' '}
        {userName(rule.createdBy)} · updated{' '}
        {new Date(rule.updatedOn).toLocaleString()} by{' '}
        {userName(rule.updatedBy)}
      </Text>
    </>
  );
}

function userName(user: Rule['createdBy']): string {
  return user?.displayName ?? user?.username ?? 'unknown';
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper withBorder p="md" component="section" aria-label={title}>
      <Title order={5} mb="xs">
        {title}
      </Title>
      <Stack gap={6}>{children}</Stack>
    </Paper>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="sm" style={{ wordBreak: 'break-word' }}>
        {children}
      </Text>
    </div>
  );
}
