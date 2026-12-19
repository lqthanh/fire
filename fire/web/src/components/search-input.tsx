import { TextInput } from '@mantine/core';
import { useDebouncedCallback } from '@mantine/hooks';
import { IconSearch } from '@tabler/icons-react';
import { useState } from 'react';

interface SearchInputProps {
  label: string;
  defaultValue?: string;
  maxLength: number;
  /** The error for a trimmed, non-empty text, or null when it can be sent. */
  check: (text: string) => string | null;
  /** Called (debounced) with the trimmed text, or undefined when empty. */
  onSearch: (text: string | undefined) => void;
}

/**
 * A list's search box. Text the API would refuse is flagged on the input and
 * never sent, so the list keeps its last results instead of an error.
 */
export function SearchInput({
  label,
  defaultValue,
  maxLength,
  check,
  onSearch,
}: SearchInputProps) {
  const [error, setError] = useState<string | null>(null);
  const search = useDebouncedCallback(onSearch, 300);
  return (
    <TextInput
      aria-label={label}
      placeholder={label}
      leftSection={<IconSearch size={16} />}
      defaultValue={defaultValue}
      maxLength={maxLength}
      error={error}
      onChange={(event) => {
        const text = event.currentTarget.value.trim();
        const problem = text ? check(text) : null;
        setError(problem);
        if (problem) search.cancel();
        else search(text || undefined);
      }}
    />
  );
}
