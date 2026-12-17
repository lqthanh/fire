import { isIPv4, isIPv6 } from 'node:net';

/**
 * Addresses accepted by Windows Firewall in `-LocalAddress` / `-RemoteAddress`
 * (the "These IP addresses" list of the Scope tab).
 */
export type AddressKind = 'ip' | 'subnet' | 'range' | 'keyword';

export interface ParsedAddress {
  kind: AddressKind;
  /** Canonical form, stored in the database: duplicates compare equal. */
  value: string;
}

/** Windows keywords, in their canonical spelling. */
export const ADDRESS_KEYWORDS = [
  'LocalSubnet',
  'DNS',
  'DHCP',
  'WINS',
  'DefaultGateway',
  'Internet',
  'Intranet',
  'IntranetRemoteAccess',
  'PlayToDevice',
] as const;

const keywordsByLowerCase = new Map(
  ADDRESS_KEYWORDS.map((k) => [k.toLowerCase(), k]),
);

export class InvalidAddressError extends Error {}

type Family = 4 | 6;

interface Ip {
  family: Family;
  value: bigint;
}

function parseIp(text: string): Ip | null {
  if (isIPv4(text)) {
    const value = text
      .split('.')
      .reduce((acc, part) => (acc << 8n) | BigInt(Number(part)), 0n);
    return { family: 4, value };
  }
  if (isIPv6(text) && !text.includes('%') && !text.includes('.')) {
    const [head, tail = ''] = text.toLowerCase().split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const groups = text.includes('::')
      ? [
          ...left,
          ...Array<string>(8 - left.length - right.length).fill('0'),
          ...right,
        ]
      : left;
    const value = groups.reduce(
      (acc, group) => (acc << 16n) | BigInt(parseInt(group, 16)),
      0n,
    );
    return { family: 6, value };
  }
  return null;
}

const bits = (family: Family) => (family === 4 ? 32 : 128);

function formatIp({ family, value }: Ip): string {
  if (family === 4) {
    return [24n, 16n, 8n, 0n]
      .map((shift) => String((value >> shift) & 0xffn))
      .join('.');
  }
  const groups = Array.from(
    { length: 8 },
    (_, i) => (value >> BigInt((7 - i) * 16)) & 0xffffn,
  );
  // RFC 5952: compress the longest run (2+) of zero groups.
  let bestStart = -1;
  let bestLength = 0;
  for (let i = 0; i < 8;) {
    if (groups[i] !== 0n) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && groups[j] === 0n) j++;
    if (j - i > bestLength && j - i >= 2) {
      bestStart = i;
      bestLength = j - i;
    }
    i = j;
  }
  const hex = groups.map((g) => g.toString(16));
  if (bestStart < 0) return hex.join(':');
  return `${hex.slice(0, bestStart).join(':')}::${hex.slice(bestStart + bestLength).join(':')}`;
}

function parsePrefix(text: string, family: Family): number {
  if (/^\d{1,3}$/.test(text)) {
    const prefix = Number(text);
    if (prefix <= bits(family)) return prefix;
  } else if (family === 4) {
    // Dotted mask: 255.255.255.0 -> 24, contiguous ones only.
    const mask = parseIp(text);
    if (mask?.family === 4) {
      const ones = mask.value.toString(2).padStart(32, '0');
      if (/^1*0*$/.test(ones))
        return ones.indexOf('0') === -1 ? 32 : ones.indexOf('0');
    }
  }
  throw new InvalidAddressError(`Invalid prefix or mask "${text}"`);
}

/**
 * Validates one address and returns its canonical form:
 * - `10.0.0.1/32` -> `10.0.0.1`, `198.51.100.7/24` -> `198.51.100.0/24`
 * - `10.0.0.0/255.255.0.0` -> `10.0.0.0/16`
 * - `2001:DB8:0:0::1` -> `2001:db8::1`
 * - `10.0.0.9-10.0.0.9` -> `10.0.0.9`; a reversed range is an error
 * - `localsubnet` -> `LocalSubnet`
 */
export function parseFirewallAddress(input: string): ParsedAddress {
  const text = input.trim();

  const keyword = keywordsByLowerCase.get(text.toLowerCase());
  if (keyword) return { kind: 'keyword', value: keyword };

  if (text.includes('/')) {
    const [address, prefixText, ...rest] = text.split('/');
    const ip = parseIp(address);
    if (!ip || rest.length > 0)
      throw new InvalidAddressError(`Invalid subnet "${text}"`);
    const prefix = parsePrefix(prefixText, ip.family);
    const hostBits = BigInt(bits(ip.family) - prefix);
    const network = {
      family: ip.family,
      value: (ip.value >> hostBits) << hostBits,
    };
    if (prefix === bits(ip.family))
      return { kind: 'ip', value: formatIp(network) };
    return { kind: 'subnet', value: `${formatIp(network)}/${prefix}` };
  }

  if (text.includes('-')) {
    const [startText, endText, ...rest] = text
      .split('-')
      .map((part) => part.trim());
    const start = parseIp(startText);
    const end = parseIp(endText ?? '');
    if (!start || !end || rest.length > 0)
      throw new InvalidAddressError(`Invalid range "${text}"`);
    if (start.family !== end.family) {
      throw new InvalidAddressError(`Range "${text}" mixes IPv4 and IPv6`);
    }
    if (start.value > end.value)
      throw new InvalidAddressError(`Range "${text}" starts after it ends`);
    if (start.value === end.value)
      return { kind: 'ip', value: formatIp(start) };
    return { kind: 'range', value: `${formatIp(start)}-${formatIp(end)}` };
  }

  const ip = parseIp(text);
  if (!ip) {
    throw new InvalidAddressError(
      `Invalid address "${text}": expected an IP, a subnet, a range or one of ${ADDRESS_KEYWORDS.join(', ')}`,
    );
  }
  return { kind: 'ip', value: formatIp(ip) };
}

/** Kind of an address already stored in canonical form. */
export function addressKind(value: string): AddressKind {
  if (keywordsByLowerCase.has(value.toLowerCase())) return 'keyword';
  if (value.includes('/')) return 'subnet';
  if (value.includes('-')) return 'range';
  return 'ip';
}
