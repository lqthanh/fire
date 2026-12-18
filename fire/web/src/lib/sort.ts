/** `?sort=` values of the API: `field` ascending, `-field` descending. */
export function describeSort(
  sort: string | undefined,
  field: string,
): 'asc' | 'desc' | null {
  if (sort === field) return 'asc';
  if (sort === `-${field}`) return 'desc';
  return null;
}

/** Next sort when the header of `field` is clicked: asc -> desc -> none. */
export function toggleSort(sort: string | undefined, field: string): string {
  const current = describeSort(sort, field);
  if (current === null) return field;
  if (current === 'asc') return `-${field}`;
  return '';
}
