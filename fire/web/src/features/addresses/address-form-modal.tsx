import {
  Button,
  Group,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDebouncedValue } from '@mantine/hooks';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { RuleAddress } from '../../api/generated';
import {
  createRuleAddressMutation,
  listRulesOptions,
  updateRuleAddressMutation,
} from '../../api/generated/@tanstack/react-query.gen';
import { useApiMutation } from '../../lib/use-api-mutation';
import { invalidateAddresses } from './address-queries';

type Side = RuleAddress['side'];

export const ADDRESS_HELP =
  'An IP (203.0.113.10), a subnet (198.51.100.0/24), a range (10.0.0.1-10.0.0.50) or a keyword (LocalSubnet, DNS, DHCP, WINS, DefaultGateway, Internet, Intranet)';

interface AddressFormModalProps {
  opened: boolean;
  onClose: () => void;
  /** Edit this address; create a new one when absent. */
  address?: RuleAddress;
  /** Fixed rule for a new address; the user picks one when absent. */
  ruleId?: string;
  defaultSide?: Side;
}

interface AddressFormValues {
  ruleId: string;
  side: Side;
  address: string;
}

export function AddressFormModal({
  opened,
  onClose,
  address,
  ruleId,
  defaultSide = 'remote',
}: AddressFormModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={address ? 'Edit IP address' : 'Add IP address'}
    >
      {/* Mounted only while open: every opening starts from fresh values. */}
      {opened && (
        <AddressForm
          address={address}
          ruleId={ruleId}
          defaultSide={defaultSide}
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
  onDone,
}: {
  address?: RuleAddress;
  ruleId?: string;
  defaultSide: Side;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<AddressFormValues>({
    mode: 'controlled',
    initialValues: {
      ruleId: address?.ruleId ?? ruleId ?? '',
      side: address?.side ?? defaultSide,
      address: address?.address ?? '',
    },
    validate: {
      ruleId: (value) => (value ? null : 'Choose a rule'),
      address: (value) =>
        !value.trim()
          ? 'Address is required'
          : value.length > 100
            ? 'At most 100 characters'
            : null,
    },
  });
  const done = () => {
    void invalidateAddresses(queryClient);
    onDone();
  };
  const create = useApiMutation(createRuleAddressMutation(), {
    form,
    success: 'Address added',
  });
  const update = useApiMutation(updateRuleAddressMutation(), {
    form,
    success: 'Address saved',
    onVersionConflict: done,
  });

  function submit(values: AddressFormValues) {
    const text = values.address.trim();
    if (address) {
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
    } else {
      create.mutate(
        { body: { ruleId: values.ruleId, side: values.side, address: text } },
        { onSuccess: done },
      );
    }
  }

  return (
    <form onSubmit={form.onSubmit(submit)} noValidate>
      <Stack>
        {!address && !ruleId && (
          <RulePicker
            value={form.getValues().ruleId}
            onChange={(value) => form.setFieldValue('ruleId', value)}
            error={form.errors.ruleId}
          />
        )}
        <div>
          <Text size="sm" fw={500} mb={4}>
            Side
          </Text>
          <SegmentedControl
            data={[
              { value: 'remote', label: 'Remote IP address' },
              { value: 'local', label: 'Local IP address' },
            ]}
            key={form.key('side')}
            {...form.getInputProps('side')}
          />
        </div>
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
        <Group justify="flex-end">
          <Button variant="default" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" loading={create.isPending || update.isPending}>
            {address ? 'Save' : 'Add'}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

/** Searchable list of rules, loaded from the API as the user types. */
function RulePicker(props: {
  value: string;
  onChange: (value: string) => void;
  error?: ReactNode;
}) {
  const [search, setSearch] = useState('');
  const [debounced] = useDebouncedValue(search, 250);
  const rules = useQuery({
    ...listRulesOptions({
      query: {
        search: debounced.trim() || undefined,
        limit: 20,
        sort: 'displayName',
      },
    }),
    meta: { silent: true },
  });
  const data = (rules.data?.items ?? []).map((rule) => ({
    value: rule.id,
    label: rule.displayName,
  }));
  return (
    <Select
      label="Rule"
      placeholder="Search rules"
      withAsterisk
      searchable
      searchValue={search}
      onSearchChange={setSearch}
      data={data}
      value={props.value || null}
      onChange={(value) => props.onChange(value ?? '')}
      error={props.error}
      nothingFoundMessage={rules.isFetching ? 'Loading…' : 'No rules found'}
      filter={({ options }) => options}
    />
  );
}
