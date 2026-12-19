import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconAlertCircle, IconCheck } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { errorMessage, isApiError } from '../../api/api-error';
import { createRuleAddress, type RuleAddress } from '../../api/generated';
import {
  listRulesOptions,
  updateRuleAddressMutation,
} from '../../api/generated/@tanstack/react-query.gen';
import { hasNameChars, NAME_CHARS_MESSAGE } from '../../lib/input-rules';
import { useApiMutation } from '../../lib/use-api-mutation';
import { KIND_LABELS } from './address-actions';
import {
  addressError,
  addressListError,
  parseAddressList,
  type AddressEntry,
} from './address-list';
import { invalidateAddresses } from './address-queries';
import { parseFirewallAddress } from './firewall-address';

type Side = RuleAddress['side'];

export const ADDRESS_HELP =
  'An IP (203.0.113.10), a subnet (198.51.100.0/24), a range (10.0.0.1-10.0.0.50) or, for remote addresses, a keyword (LocalSubnet, DNS, DHCP, WINS, DefaultGateway, Internet, Intranet)';

interface AddressFormModalProps {
  opened: boolean;
  onClose: () => void;
  /** Edit this address; create a new one when absent. */
  address?: RuleAddress;
  /** Fixed rule for a new address; the user picks one when absent. */
  ruleId?: string;
  defaultSide?: Side;
}

export function AddressFormModal({
  opened,
  onClose,
  address,
  ruleId,
  defaultSide = 'remote',
}: AddressFormModalProps) {
  // While addresses are being sent, the dialog stays open to show the result.
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      opened={opened}
      onClose={busy ? () => undefined : onClose}
      closeOnEscape={!busy}
      closeOnClickOutside={!busy}
      withCloseButton={!busy}
      title={address ? 'Edit IP address' : 'Add IP address'}
    >
      {/* Mounted only while open: every opening starts from fresh values. */}
      {opened && (
        <AddressForm
          address={address}
          ruleId={ruleId}
          defaultSide={defaultSide}
          onBusyChange={setBusy}
          onDone={onClose}
        />
      )}
    </Modal>
  );
}

function AddressForm({
  address,
  ruleId,
  defaultSide,
  onBusyChange,
  onDone,
}: {
  address?: RuleAddress;
  ruleId?: string;
  defaultSide: Side;
  onBusyChange: (busy: boolean) => void;
  onDone: () => void;
}) {
  return address ? (
    <EditAddressForm address={address} onDone={onDone} />
  ) : (
    <AddAddressesForm
      ruleId={ruleId}
      defaultSide={defaultSide}
      onBusyChange={onBusyChange}
      onDone={onDone}
    />
  );
}

function SideInput(
  props: ReturnType<UseFormReturnType<{ side: Side }>['getInputProps']>,
) {
  return (
    <div>
      <Text size="sm" fw={500} mb={4}>
        Side
      </Text>
      <SegmentedControl
        data={[
          { value: 'remote', label: 'Remote IP address' },
          { value: 'local', label: 'Local IP address' },
        ]}
        {...props}
      />
    </div>
  );
}

function FormButtons({
  label,
  loading,
  onCancel,
}: {
  label: string;
  loading: boolean;
  onCancel: () => void;
}) {
  return (
    <Group justify="flex-end">
      <Button variant="default" onClick={onCancel} disabled={loading}>
        Cancel
      </Button>
      <Button type="submit" loading={loading}>
        {label}
      </Button>
    </Group>
  );
}

interface EditValues {
  side: Side;
  address: string;
}

function EditAddressForm({
  address,
  onDone,
}: {
  address: RuleAddress;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<EditValues>({
    mode: 'controlled',
    initialValues: { side: address.side, address: address.address },
    validate: { address: (value, values) => addressError(value, values.side) },
  });
  const done = () => {
    void invalidateAddresses(queryClient);
    onDone();
  };
  const update = useApiMutation(updateRuleAddressMutation(), {
    form,
    success: 'Address saved',
    onVersionConflict: done,
  });

  function submit(values: EditValues) {
    const text = parseFirewallAddress(values.address).value;
    const body = {
      ...(values.side !== address.side && { side: values.side }),
      ...(text !== address.address && { address: text }),
    };
    if (Object.keys(body).length === 0) {
      onDone();
      return;
    }
    update.mutate(
      {
        path: { id: address.id },
        body,
        headers: { 'If-Match': `"${address.version}"` },
      },
      { onSuccess: done },
    );
  }

  const { address: value, side } = form.getValues();
  return (
    <form onSubmit={form.onSubmit(submit)} noValidate>
      <Stack>
        <SideInput key={form.key('side')} {...form.getInputProps('side')} />
        <TextInput
          label="Address"
          description={ADDRESS_HELP}
          placeholder="203.0.113.10"
          withAsterisk
          data-autofocus
          maxLength={100}
          key={form.key('address')}
          {...form.getInputProps('address')}
        />
        {value.trim() && (
          <AddressPreview entries={parseAddressList(value, side)} />
        )}
        <FormButtons
          label="Save"
          loading={update.isPending}
          onCancel={onDone}
        />
      </Stack>
    </form>
  );
}

interface AddValues {
  ruleId: string;
  side: Side;
  addresses: string;
}

interface Failure {
  address: string;
  message: string;
}

/** Statuses about one address: the others in the list may still go in. */
const PER_ADDRESS_STATUSES = new Set([400, 409]);

function AddAddressesForm({
  ruleId,
  defaultSide,
  onBusyChange,
  onDone,
}: {
  ruleId?: string;
  defaultSide: Side;
  onBusyChange: (busy: boolean) => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [failures, setFailures] = useState<Failure[]>([]);
  const form = useForm<AddValues>({
    mode: 'controlled',
    initialValues: { ruleId: ruleId ?? '', side: defaultSide, addresses: '' },
    validate: {
      ruleId: (value) => (value ? null : 'Choose a rule'),
      addresses: (value, values) =>
        addressListError(parseAddressList(value, values.side)),
    },
  });

  // One request per address, in order: a failure leaves the others alone.
  const add = useMutation({
    meta: { handlesErrors: true },
    mutationFn: async (values: AddValues) => {
      const entries = parseAddressList(values.addresses, values.side).filter(
        (entry) => entry.ok,
      );
      const failed: Failure[] = [];
      let added = 0;
      for (const [index, entry] of entries.entries()) {
        try {
          await createRuleAddress({
            body: {
              ruleId: values.ruleId,
              side: values.side,
              address: entry.value,
            },
            throwOnError: true,
          });
          added++;
        } catch (error) {
          failed.push({ address: entry.value, message: errorMessage(error) });
          if (!isApiError(error) || !PER_ADDRESS_STATUSES.has(error.status)) {
            // About the rule or the session: the rest would fail the same way.
            failed.push(
              ...entries.slice(index + 1).map((rest) => ({
                address: rest.value,
                message: 'Not sent',
              })),
            );
            break;
          }
        }
      }
      return { added, failed };
    },
    onSettled: () => onBusyChange(false),
    onSuccess: ({ added, failed }) => {
      if (added > 0) void invalidateAddresses(queryClient);
      if (failed.length === 0) {
        notifications.show({
          color: 'green',
          message: added === 1 ? 'Address added' : `${added} addresses added`,
        });
        onDone();
        return;
      }
      if (added > 0) {
        notifications.show({
          color: 'yellow',
          message: `${added} of ${added + failed.length} addresses added`,
        });
      }
      // Keep only what is left to fix.
      form.setFieldValue(
        'addresses',
        failed.map((failure) => failure.address).join('\n'),
      );
      setFailures(failed);
    },
  });

  const values = form.getValues();
  const entries = parseAddressList(values.addresses, values.side);
  return (
    <form
      onSubmit={form.onSubmit((submitted) => {
        setFailures([]);
        onBusyChange(true);
        add.mutate(submitted);
      })}
      noValidate
    >
      <Stack>
        {!ruleId && (
          <RulePicker
            label="Rule"
            withAsterisk
            value={values.ruleId}
            onChange={(value) => form.setFieldValue('ruleId', value)}
            error={form.errors.ruleId}
          />
        )}
        <SideInput key={form.key('side')} {...form.getInputProps('side')} />
        <Textarea
          label="Addresses"
          description={`One per line, or separated by commas. ${ADDRESS_HELP}`}
          placeholder={'203.0.113.10\n198.51.100.0/24'}
          withAsterisk
          data-autofocus
          autosize
          minRows={3}
          maxRows={10}
          key={form.key('addresses')}
          {...form.getInputProps('addresses')}
        />
        {failures.length > 0 && (
          <Alert color="red" variant="light" title="Not added">
            <Stack gap={4}>
              {failures.map((failure) => (
                <Text key={failure.address} size="sm">
                  <Text span ff="monospace" fw={500}>
                    {failure.address}
                  </Text>
                  : {failure.message}
                </Text>
              ))}
            </Stack>
          </Alert>
        )}
        {entries.length > 0 && <AddressPreview entries={entries} />}
        <FormButtons
          label={entries.length > 1 ? `Add ${entries.length} addresses` : 'Add'}
          loading={add.isPending}
          onCancel={onDone}
        />
      </Stack>
    </form>
  );
}

/** How each address will be stored, or why it cannot be. */
function AddressPreview({ entries }: { entries: AddressEntry[] }) {
  return (
    <Stack gap={4} aria-label="Address preview" component="section">
      {entries.map((entry, index) =>
        entry.ok ? (
          <Group key={index} gap="xs" wrap="nowrap">
            <IconCheck size={14} color="var(--mantine-color-green-6)" />
            <Badge variant="light" color="gray" size="sm">
              {KIND_LABELS[entry.kind]}
            </Badge>
            <Text size="sm" ff="monospace">
              {entry.value}
            </Text>
            {entry.value !== entry.input && (
              <Text size="xs" c="dimmed">
                from {entry.input}
              </Text>
            )}
          </Group>
        ) : (
          <Group key={index} gap="xs" wrap="nowrap" align="flex-start">
            <IconAlertCircle size={14} color="var(--mantine-color-red-6)" />
            <Text size="sm" c="red">
              {entry.error}
            </Text>
          </Group>
        ),
      )}
    </Stack>
  );
}

/** Searchable list of rules, loaded from the API as the user types. */
export function RulePicker(props: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  withAsterisk?: boolean;
  error?: ReactNode;
}) {
  const [search, setSearch] = useState('');
  const [debounced] = useDebouncedValue(search, 250);
  const term = debounced.trim();
  // Text a rule name cannot hold is not sent: the API would refuse it.
  const searchable = !term || hasNameChars(term);
  const rules = useQuery({
    ...listRulesOptions({
      query: {
        search: term || undefined,
        limit: 20,
        sort: 'displayName',
      },
    }),
    enabled: searchable,
    meta: { silent: true },
  });
  const items = searchable ? (rules.data?.items ?? []) : [];
  const data = items.map((rule) => ({
    value: rule.id,
    label: rule.displayName,
  }));
  return (
    <Select
      label={props.label}
      aria-label={props.label ? undefined : 'Rule'}
      placeholder="Search rules"
      withAsterisk={props.withAsterisk}
      clearable={!props.withAsterisk}
      searchable
      searchValue={search}
      onSearchChange={setSearch}
      data={data}
      value={props.value || null}
      onChange={(value) => props.onChange(value ?? '')}
      error={props.error}
      nothingFoundMessage={
        !searchable
          ? NAME_CHARS_MESSAGE
          : rules.isFetching
            ? 'Loading…'
            : 'No rules found'
      }
      filter={({ options }) => options}
    />
  );
}
