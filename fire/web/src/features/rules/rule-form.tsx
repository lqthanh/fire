import {
  Autocomplete,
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
  ACTION_OPTIONS,
  DIRECTION_OPTIONS,
  EDGE_TRAVERSAL_OPTIONS,
  ICMP_PROTOCOLS,
  INTERFACE_TYPE_OPTIONS,
  LOCAL_PORT_KEYWORDS,
  NEW_RULE,
  PORT_PROTOCOLS,
  PROFILE_OPTIONS,
  PROTOCOL_OPTIONS,
} from './rule-options';

/** The form edits text inputs as strings; the API takes null for "none". */
export type RuleFormValues = Omit<
  Required<RuleCreate>,
  'description' | 'program' | 'service'
> & { description: string; program: string; service: string };

export function toFormValues(rule: Required<RuleCreate>): RuleFormValues {
  return {
    ...rule,
    description: rule.description ?? '',
    program: rule.program ?? '',
    service: rule.service ?? '',
  };
}

export function toRuleBody(values: RuleFormValues): Required<RuleCreate> {
  const text = (value: string) => value.trim() || null;
  return {
    ...values,
    displayName: values.displayName.trim(),
    description: text(values.description),
    program: text(values.program),
    service: text(values.service),
  };
}

const LOCAL_PORT_KEYWORD_SET = new Set(
  LOCAL_PORT_KEYWORDS.map((keyword) => keyword.toLowerCase()),
);
const MAX_LIST_ITEMS = 100;

/** Same rules as the API: a port 1-65535, a range a-b, or a keyword. */
export function portError(
  ports: string[],
  allowKeywords: boolean,
): string | null {
  if (ports.length > MAX_LIST_ITEMS) return `At most ${MAX_LIST_ITEMS} ports`;
  for (const raw of ports) {
    const value = raw.trim();
    if (allowKeywords && LOCAL_PORT_KEYWORD_SET.has(value.toLowerCase())) {
      continue;
    }
    const match = /^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/.exec(value);
    const start = Number(match?.[1]);
    const end = match?.[2] === undefined ? start : Number(match[2]);
    if (!match || start < 1 || end > 65535 || start > end) {
      return `Invalid port "${value}": expected 1-65535 or a range a-b`;
    }
  }
  return null;
}

/** Same rules as the API: "type" or "type:code", each 0-255. */
export function icmpTypeError(types: string[]): string | null {
  if (types.length > MAX_LIST_ITEMS) {
    return `At most ${MAX_LIST_ITEMS} ICMP types`;
  }
  for (const raw of types) {
    const value = raw.trim();
    if (!/^\d{1,3}(:\d{1,3})?$/.test(value)) {
      return `Invalid ICMP type "${value}": expected "type" or "type:code"`;
    }
    if (value.split(':').some((n) => Number(n) > 255)) {
      return `Invalid ICMP type "${value}": values must be 0-255`;
    }
  }
  return null;
}

/**
 * Client-side checks for quick feedback; the API runs the same rules and its
 * field errors land on the same inputs.
 */
export function validateRule(values: RuleFormValues) {
  const portsAllowed = PORT_PROTOCOLS.includes(values.protocol);
  return {
    displayName: !values.displayName.trim()
      ? 'Name is required'
      : values.displayName.length > 255
        ? 'At most 255 characters'
        : null,
    localPorts:
      values.localPorts.length > 0 && !portsAllowed
        ? 'Ports require protocol TCP or UDP'
        : portError(values.localPorts, true),
    remotePorts:
      values.remotePorts.length > 0 && !portsAllowed
        ? 'Ports require protocol TCP or UDP'
        : portError(values.remotePorts, false),
    icmpTypes:
      values.icmpTypes.length > 0 && !ICMP_PROTOCOLS.includes(values.protocol)
        ? 'ICMP types require protocol ICMPv4 or ICMPv6'
        : icmpTypeError(values.icmpTypes),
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
  program: 'programs',
  service: 'programs',
  protocol: 'protocols',
  localPorts: 'protocols',
  remotePorts: 'protocols',
  icmpTypes: 'protocols',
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
  const portsAllowed = PORT_PROTOCOLS.includes(values.protocol);
  const icmpAllowed = ICMP_PROTOCOLS.includes(values.protocol);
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
            <Tabs.Tab value="programs">
              {tabLabel('programs', 'Programs and Services')}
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
                description="Shown as the rule's name in Windows (DisplayName)"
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

          <Tabs.Panel value="programs">
            <Stack>
              <TextInput
                label="Program"
                description="Full path of the program; leave empty for all programs"
                placeholder="%SystemRoot%\System32\svchost.exe"
                maxLength={1024}
                key={form.key('program')}
                {...form.getInputProps('program')}
              />
              <TextInput
                label="Service"
                description="Short name of a Windows service; leave empty for all programs and services"
                placeholder="Dnscache"
                maxLength={256}
                key={form.key('service')}
                {...form.getInputProps('service')}
              />
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="protocols">
            <Stack>
              <Autocomplete
                label="Protocol type"
                description="any, tcp, udp, icmpv4, icmpv6 or a protocol number from 0 to 255"
                data={PROTOCOL_OPTIONS.map((option) => option.value)}
                key={form.key('protocol')}
                {...form.getInputProps('protocol')}
              />
              <TagsInput
                label="Local ports"
                description={`Ports (80), ranges (5000-5010) or ${LOCAL_PORT_KEYWORDS.join(', ')}. Empty: all ports`}
                data={LOCAL_PORT_KEYWORDS}
                disabled={!portsAllowed && values.localPorts.length === 0}
                splitChars={[',', ' ']}
                clearable
                key={form.key('localPorts')}
                {...form.getInputProps('localPorts')}
              />
              <TagsInput
                label="Remote ports"
                description="Ports (443) or ranges (1024-65535). Empty: all ports"
                disabled={!portsAllowed && values.remotePorts.length === 0}
                splitChars={[',', ' ']}
                clearable
                key={form.key('remotePorts')}
                {...form.getInputProps('remotePorts')}
              />
              <TagsInput
                label="ICMP types"
                description='A type ("8") or type:code ("3:4"). Empty: all types'
                disabled={!icmpAllowed && values.icmpTypes.length === 0}
                splitChars={[',', ' ']}
                clearable
                key={form.key('icmpTypes')}
                {...form.getInputProps('icmpTypes')}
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
