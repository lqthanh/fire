import { notifications } from '@mantine/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { Rule } from '../../api/generated';
import {
  getRuleOptions,
  getRuleQueryKey,
  listRulesQueryKey,
  updateRuleMutation,
} from '../../api/generated/@tanstack/react-query.gen';
import { PageHeader } from '../../components/page-header';
import { QueryState } from '../../components/query-state';
import { useApiMutation } from '../../lib/use-api-mutation';
import { RuleForm, toRuleBody, useRuleForm } from './rule-form';
import { changedFields, toRuleValues } from './rule-diff';

export function RuleEditPage({ ruleId }: { ruleId: string }) {
  const rule = useQuery(getRuleOptions({ path: { id: ruleId } }));
  return (
    <>
      <PageHeader
        title={rule.data ? `Edit ${rule.data.displayName}` : 'Edit rule'}
        breadcrumbs={[
          { label: 'Firewall rules', to: '/rules' },
          ...(rule.data
            ? [{ label: rule.data.displayName, to: `/rules/${ruleId}` }]
            : []),
        ]}
      />
      <QueryState query={rule}>
        {/* Keyed by version: a reload after a conflict resets the form. */}
        {(loaded) => <EditRuleForm key={loaded.version} rule={loaded} />}
      </QueryState>
    </>
  );
}

function EditRuleForm({ rule }: { rule: Rule }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const form = useRuleForm(toRuleValues(rule));
  const detailKey = getRuleQueryKey({ path: { id: rule.id } });
  const update = useApiMutation(updateRuleMutation(), {
    form,
    success: 'Rule saved',
    onVersionConflict: () =>
      void queryClient.invalidateQueries({ queryKey: detailKey }),
  });
  const backToRule = () =>
    void navigate({ to: '/rules/$ruleId', params: { ruleId: rule.id } });

  return (
    <RuleForm
      form={form}
      submitLabel="Save"
      submitting={update.isPending}
      onCancel={backToRule}
      onSubmit={(values) => {
        const changes = changedFields(rule, toRuleBody(values));
        if (Object.keys(changes).length === 0) {
          notifications.show({ message: 'Nothing changed' });
          backToRule();
          return;
        }
        update.mutate(
          {
            path: { id: rule.id },
            body: changes,
            headers: { 'If-Match': `"${rule.version}"` },
          },
          {
            onSuccess: (saved) => {
              queryClient.setQueryData(detailKey, saved);
              void queryClient.invalidateQueries({
                queryKey: listRulesQueryKey(),
              });
              backToRule();
            },
          },
        );
      }}
    />
  );
}
