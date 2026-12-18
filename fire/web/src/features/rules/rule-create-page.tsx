import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  createRuleMutation,
  listRulesQueryKey,
} from '../../api/generated/@tanstack/react-query.gen';
import { PageHeader } from '../../components/page-header';
import { useApiMutation } from '../../lib/use-api-mutation';
import { RuleForm, toRuleBody, useRuleForm } from './rule-form';

export function RuleCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const form = useRuleForm();
  const create = useApiMutation(createRuleMutation(), {
    form,
    success: (rule) => `Rule "${rule.displayName}" created`,
  });

  return (
    <>
      <PageHeader
        title="New rule"
        breadcrumbs={[{ label: 'Firewall rules', to: '/rules' }]}
      />
      <RuleForm
        form={form}
        submitLabel="Create rule"
        submitting={create.isPending}
        onCancel={() => void navigate({ to: '/rules' })}
        onSubmit={(values) =>
          create.mutate(
            { body: toRuleBody(values) },
            {
              onSuccess: (rule) => {
                void queryClient.invalidateQueries({
                  queryKey: listRulesQueryKey(),
                });
                void navigate({
                  to: '/rules/$ruleId',
                  params: { ruleId: rule.id },
                });
              },
            },
          )
        }
      />
    </>
  );
}
