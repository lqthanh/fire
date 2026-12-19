import type { RuleAddressCreate } from '../../api/generated';
import { ADDRESS_CHARS_MESSAGE, hasAddressChars } from '../../lib/input-rules';
import {
  InvalidAddressError,
  parseFirewallAddress,
  type AddressKind,
  type ParsedAddress,
} from './firewall-address';

type Side = NonNullable<RuleAddressCreate['side']>;

/** Windows offers its keywords (DNS, LocalSubnet, ...) for remote addresses only. */
export const LOCAL_KEYWORD_MESSAGE =
  'Keywords are for remote addresses only: use an IP, a subnet or a range';

/** Checks and canonicalizes one address as the API does. */
function checkAddress(input: string, side: Side): ParsedAddress {
  if (input.length > 100)
    throw new InvalidAddressError('At most 100 characters');
  if (!hasAddressChars(input))
    throw new InvalidAddressError(ADDRESS_CHARS_MESSAGE);
  const parsed = parseFirewallAddress(input);
  if (side === 'local' && parsed.kind === 'keyword') {
    throw new InvalidAddressError(LOCAL_KEYWORD_MESSAGE);
  }
  return parsed;
}

/** At most this many addresses are added in one go. */
export const MAX_ADDRESSES = 50;

export type AddressEntry =
  | { input: string; ok: true; kind: AddressKind; value: string }
  | { input: string; ok: false; error: string };

/** Checks one address as the API would; returns the error or null. */
export function addressError(
  input: string,
  side: Side = 'remote',
): string | null {
  if (!input.trim()) return 'Address is required';
  try {
    checkAddress(input.trim(), side);
    return null;
  } catch (error) {
    if (error instanceof InvalidAddressError) return error.message;
    throw error;
  }
}

/**
 * Splits pasted text into addresses (one per line, or separated by commas
 * or semicolons) and checks each one. An address listed twice, even written
 * differently (`10.0.0.1` and `10.0.0.1/32`), is an error.
 */
export function parseAddressList(
  text: string,
  side: Side = 'remote',
): AddressEntry[] {
  const seen = new Set<string>();
  return text
    .split(/[\n,;]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((input): AddressEntry => {
      try {
        const { kind, value } = checkAddress(input, side);
        if (seen.has(value)) {
          return { input, ok: false, error: `Listed twice (${value})` };
        }
        seen.add(value);
        return { input, ok: true, kind, value };
      } catch (error) {
        if (!(error instanceof InvalidAddressError)) throw error;
        return { input, ok: false, error: error.message };
      }
    });
}

/** Form error for a list, or null when every entry can be sent. */
export function addressListError(entries: AddressEntry[]): string | null {
  if (entries.length === 0) return 'Enter at least one address';
  if (entries.length > MAX_ADDRESSES) {
    return `At most ${MAX_ADDRESSES} addresses at a time`;
  }
  const invalid = entries.filter((entry) => !entry.ok).length;
  if (invalid > 0) {
    return invalid === 1
      ? 'Fix the invalid address below'
      : `Fix the ${invalid} invalid addresses below`;
  }
  return null;
}
