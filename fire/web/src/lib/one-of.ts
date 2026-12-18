/** `value` when it is one of `allowed`, else undefined: narrows a Select's string. */
export function oneOf<const T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
): T | undefined {
  return allowed.find((option) => option === value);
}
