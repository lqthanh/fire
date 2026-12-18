import {
  Group,
  Pagination,
  Select,
  Table,
  Text,
  UnstyledButton,
} from '@mantine/core';
import {
  IconArrowDown,
  IconArrowUp,
  IconArrowsSort,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { describeSort, toggleSort } from '../lib/sort';

interface SortableThProps {
  field: string;
  sort: string | undefined;
  onSort: (sort: string) => void;
  children: ReactNode;
}

/** A column header that cycles ascending -> descending -> unsorted. */
export function SortableTh({ field, sort, onSort, children }: SortableThProps) {
  const direction = describeSort(sort, field);
  const Icon =
    direction === 'asc'
      ? IconArrowUp
      : direction === 'desc'
        ? IconArrowDown
        : IconArrowsSort;
  return (
    <Table.Th
      aria-sort={
        direction === 'asc'
          ? 'ascending'
          : direction === 'desc'
            ? 'descending'
            : 'none'
      }
    >
      <UnstyledButton onClick={() => onSort(toggleSort(sort, field))}>
        <Group gap={4} wrap="nowrap">
          <Text fw={600} size="sm">
            {children}
          </Text>
          <Icon size={14} aria-hidden />
        </Group>
      </UnstyledButton>
    </Table.Th>
  );
}

interface TablePaginationProps {
  page: number;
  limit: number;
  total: number;
  onChange: (change: { page: number; limit: number }) => void;
}

export const PAGE_SIZES = ['10', '20', '50', '100'];

export function TablePagination({
  page,
  limit,
  total,
  onChange,
}: TablePaginationProps) {
  const pages = Math.max(1, Math.ceil(total / limit));
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <Group justify="space-between" mt="md">
      <Text size="sm" c="dimmed">
        {total === 0 ? 'No items' : `${from}–${to} of ${total}`}
      </Text>
      <Group gap="sm">
        <Select
          aria-label="Rows per page"
          data={PAGE_SIZES}
          value={String(limit)}
          onChange={(value) =>
            onChange({ page: 1, limit: Number(value ?? limit) })
          }
          w={80}
          size="xs"
          allowDeselect={false}
        />
        <Pagination
          total={pages}
          value={Math.min(page, pages)}
          onChange={(next) => onChange({ page: next, limit })}
          size="sm"
        />
      </Group>
    </Group>
  );
}
