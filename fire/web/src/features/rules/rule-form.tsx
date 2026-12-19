import {
  Button,
  Checkbox,
  Group,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Tabs,
  TagsInput,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { useState } from 'react';
import type { RuleCreate } from '../../api/generated';
import {
  hasNameChars,
  hasTextChars,
  NAME_CHARS_MESSAGE,
  NAME_HINT,
  TEXT_CHARS_MESSAGE,
} from '../../lib/input-rules';
import {
  ACTION_OPTIONS,
  DIRECTION_OPTIONS,
  EDGE_TRAVERSAL_OPTIONS,
  INTERFACE_TYPE_OPTIONS,
  NEW_RULE,
  PROFILE_OPTIONS,
  PROTOCOL_OPTIONS,
} from './rule-options';

/** The form edits text inputs as strings; the API takes null for "none". */
export type RuleFormValues = Omit<Required<RuleCreate>, 'description'> & {
  description: string;
};

export function toFormValues(rule: Required<RuleCreate>): RuleFormValues {
  return {
    ...rule,
    description: rule.description ?? '',
  };
}

export function toRuleBody(values: RuleFormValues): Required<RuleCreate> {
  const text = (value: string) => value.trim() || null;
  return {
    ...values,
    displayName: values.displayName.trim(),
    description: text(values.description),
  };
}

const MAX_LIST_ITEMS = 100;

/** Same rules as the API: a port 1-65535 or a range a-b. */
export function portError(ports: string[]): string | null {
  if (ports.length > MAX_LIST_ITEMS) return `At most ${MAX_LIST_ITEMS} ports`;
  for (const raw of ports) {
    const value = raw.trim();
    const match = /^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/.exec(value);
    const start = Number(match?.[1]);
    const end = match?.[2] === undefined ? start : Number(match[2]);
    if (!match || start < 1 || end > 65535 || start > end) {
      return `Invalid port "${value}": expected 1-65535 or a range a-b`;
    }
  }
  return null;
}

function nameError(value: string): string | null {
  const name = value.trim();
  if (!name) return 'Name is required';
  if (name.length > 255) return 'At most 255 characters';
  return hasNameChars(name) ? null : NAME_CHARS_MESSAGE;
}

/**
 * Client-side checks for quick feedback; the API runs the same rules and its
 * field errors land on the same inputs.
 */
export function validateRule(values: RuleFormValues) {
  return {
    displayName: nameError(values.displayName),
    description:
      values.description.trim() && !hasTextChars(values.description.trim())
        ? TEXT_CHARS_MESSAGE
        : null,
    localPorts: portError(values.localPorts),
    remotePorts: portError(values.remotePorts),
    edgeTraversal:
      values.edgeTraversal !== 'block' && values.direction !== 'inbound'
        ? 'Edge traversal applies to inbound rules only'
        : null,
  };
}

export function useRuleForm(initial: Required<RuleCreate> = NEW_RULE) {
  return useForm<RuleFormValues>({
    mode: 'controlled',
    initialValues: toFormValues(initial),
    validate: validateRule,
  });
}

/** Which tab holds each field, in tab order, to open the tab of an error. */
const FIELD_TABS: Record<string, string> = {
  displayName: 'general',
  description: 'general',
  enabled: 'general',
  direction: 'general',
  action: 'general',
  protocol: 'protocols',
  localPorts: 'protocols',
  remotePorts: 'protocols',
  localAddressMode: 'scope',
  remoteAddressMode: 'scope',
  profiles: 'advanced',
  interfaceTypes: 'advanced',
  edgeTraversal: 'advanced',
};

interface RuleFormProps {
  form: UseFormReturnType<RuleFormValues>;
  onSubmit: (values: RuleFormValues) => void;
  onCancel: () => void;
  submitting: boolean;
  submitLabel: string;
}

/** The rule's properties, in the tabs of the Windows rule Properties dialog. */
export function RuleForm({
  form,
  onSubmit,
  onCancel,
  submitting,
  submitLabel,
}: RuleFormProps) {
  const values = form.getValues();
  const errorTabs = new Set(
    Object.keys(form.errors).map((field) => FIELD_TABS[field]),
  );

  // When the form is refused (client checks on submit, or field errors from
  // the API) and the open tab shows none of the errors, open the tab of the
  // first one. Fixing an error never moves the user.
  const [openTab, setOpenTab] = useState<string | null>('general');
  const openFirstErrorTab = (errors: Record<string, unknown>) => {
    const fields = Object.keys(errors).filter((field) => errors[field]);
    if (fields.some((field) => FIELD_TABS[field] === openTab)) return;
    const first = Object.keys(FIELD_TABS).find((f) => fields.includes(f));
    if (first) setOpenTab(FIELD_TABS[first] ?? null);
  };
  const errorFields = Object.keys(form.errors).filter((f) => form.errors[f]);
  const [seenErrors, setSeenErrors] = useState(errorFields);
  if (errorFields.join() !== seenErrors.join()) {
    setSeenErrors(errorFields);
    // New fields with errors outside a submit: the API answered.
    if (errorFields.some((field) => !seenErrors.includes(field))) {
      openFirstErrorTab(form.errors);
    }
  }
  const tabLabel = (tab: string, label: string) => (
    <Text span c={errorTabs.has(tab) ? 'red' : undefined} size="sm">
      {label}
    </Text>
  );

  return (
    <form onSubmit={form.onSubmit(onSubmit, openFirstErrorTab)} noValidate>
      <Paper withBorder p="md">
        <Tabs value={openTab} onChange={setOpenTab} keepMounted>
          <Tabs.List mb="md">
            <Tabs.Tab value="general">
              {tabLabel('general', 'General')}
            </Tabs.Tab>
            <Tabs.Tab value="protocols">
              {tabLabel('protocols', 'Protocols and Ports')}
            </Tabs.Tab>
            <Tabs.Tab value="scope">{tabLabel('scope', 'Scope')}</Tabs.Tab>
            <Tabs.Tab value="advanced">
              {tabLabel('advanced', 'Advanced')}
            </Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="general">
            <Stack>
              <TextInput
                label="Name"
                description={`Shown as the rule's name in Windows (DisplayName). Use ${NAME_HINT}`}
                withAsterisk
                maxLength={255}
                key={form.key('displayName')}
                {...form.getInputProps('displayName')}
              />
              <Textarea
                label="Description"
                autosize
                minRows={2}
                maxLength={10_000}
                key={form.key('description')}
                {...form.getInputProps('description')}
              />
              <Switch
                label="Enabled"
                key={form.key('enabled')}
                {...form.getInputProps('enabled', { type: 'checkbox' })}
              />
              <div>
                <Text size="sm" fw={500} mb={4}>
                  Direction
                </Text>
                <SegmentedControl
                  data={DIRECTION_OPTIONS}
                  key={form.key('direction')}
                  {...form.getInputProps('direction')}
                />
              </div>
              <div>
                <Text size="sm" fw={500} mb={4}>
                  Action
                </Text>
                <SegmentedControl
                  data={ACTION_OPTIONS}
                  color={values.action === 'block' ? 'red' : 'green'}
                  key={form.key('action')}
                  {...form.getInputProps('action')}
                />
              </div>
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="protocols">
            <Stack>
              <div>
                <Text size="sm" fw={500} id="rule-protocol-label">
                  Protocol type
                </Text>
                <Text size="xs" c="dimmed" mb={4}>
                  FIRE manages TCP and UDP rules only.
                </Text>
                <SegmentedControl
                  aria-labelledby="rule-protocol-label"
                  data={PROTOCOL_OPTIONS}
                  key={form.key('protocol')}
                  {...form.getInputProps('protocol')}
                />
              </div>
              <TagsInput
                label="Local ports"
                description="Ports (443) or ranges (27015-27030). Empty: all ports"
                splitChars={[',', ' ']}
                clearable
                key={form.key('localPorts')}
                {...form.getInputProps('localPorts')}
              />
              <TagsInput
                label="Remote ports"
                description="Ports (443) or ranges (1024-65535). Empty: all ports"
                splitChars={[',', ' ']}
                clearable
                key={form.key('remotePorts')}
                {...form.getInputProps('remotePorts')}
              />
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="scope">
            <Stack>
              {(['localAddressMode', 'remoteAddressMode'] as const).map(
                (field) => (
                  <div key={field}>
                    <Text size="sm" fw={500} mb={4}>
                      {field === 'localAddressMode'
                        ? 'Local IP address'
                        : 'Remote IP address'}
                    </Text>
                    <SegmentedControl
                      data={[
                        { value: 'any', label: 'Any IP address' },
                        { value: 'specific', label: 'These IP addresses' },
                      ]}
                      key={form.key(field)}
                      {...form.getInputProps(field)}
                    />
                  </div>
                ),
              )}
              <Text size="sm" c="dimmed">
                The addresses of a side set to "These IP addresses" are managed
                on the rule's page and in IP addresses.
              </Text>
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="advanced">
            <Stack>
              <Checkbox.Group
                label="Profiles"
                description="None checked: all profiles"
                key={form.key('profiles')}
                {...form.getInputProps('profiles')}
              >
                <Group mt="xs">
                  {PROFILE_OPTIONS.map((option) => (
                    <Checkbox
                      key={option.value}
                      value={option.value}
                      label={option.label}
                    />
                  ))}
                </Group>
              </Checkbox.Group>
              <Checkbox.Group
                label="Interface types"
                description="None checked: all interface types"
                key={form.key('interfaceTypes')}
                {...form.getInputProps('interfaceTypes')}
              >
                <Group mt="xs">
                  {INTERFACE_TYPE_OPTIONS.map((option) => (
                    <Checkbox
                      key={option.value}
                      value={option.value}
                      label={option.label}
                    />
                  ))}
                </Group>
              </Checkbox.Group>
              <Select
                label="Edge traversal"
                data={EDGE_TRAVERSAL_OPTIONS}
                allowDeselect={false}
                disabled={values.direction !== 'inbound'}
                key={form.key('edgeTraversal')}
                {...form.getInputProps('edgeTraversal')}
              />
            </Stack>
          </Tabs.Panel>
        </Tabs>
      </Paper>
      <Group justify="flex-end" mt="md">
        <Button variant="default" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
      </Group>
    </form>
  );
}
