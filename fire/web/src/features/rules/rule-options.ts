import type { Rule, RuleCreate } from '../../api/generated';

type Option<T extends string> = { value: T; label: string };

export const DIRECTION_OPTIONS: Option<Rule['direction']>[] = [
  { value: 'inbound', label: 'Inbound' },
  { value: 'outbound', label: 'Outbound' },
];

export const ACTION_OPTIONS: Option<Rule['action']>[] = [
  { value: 'allow', label: 'Allow the connection' },
  { value: 'block', label: 'Block the connection' },
];

export const PROTOCOL_OPTIONS: Option<string>[] = [
  { value: 'any', label: 'Any' },
  { value: 'tcp', label: 'TCP' },
  { value: 'udp', label: 'UDP' },
  { value: 'icmpv4', label: 'ICMPv4' },
  { value: 'icmpv6', label: 'ICMPv6' },
];

export const PROFILE_OPTIONS: Option<Rule['profiles'][number]>[] = [
  { value: 'domain', label: 'Domain' },
  { value: 'private', label: 'Private' },
  { value: 'public', label: 'Public' },
];

export const INTERFACE_TYPE_OPTIONS: Option<Rule['interfaceTypes'][number]>[] =
  [
    { value: 'wired', label: 'Local area network' },
    { value: 'wireless', label: 'Wireless' },
    { value: 'remote-access', label: 'Remote access' },
  ];

export const EDGE_TRAVERSAL_OPTIONS: Option<Rule['edgeTraversal']>[] = [
  { value: 'block', label: 'Block edge traversal' },
  { value: 'allow', label: 'Allow edge traversal' },
  { value: 'defer-user', label: 'Defer to user' },
  { value: 'defer-app', label: 'Defer to application' },
];

export const LOCAL_PORT_KEYWORDS = [
  'RPC',
  'RPCEPMap',
  'IPHTTPSIn',
  'IPHTTPSOut',
  'Teredo',
  'PlayToDiscovery',
];

export const PORT_PROTOCOLS = ['tcp', 'udp'];
export const ICMP_PROTOCOLS = ['icmpv4', 'icmpv6'];

export function labelOf<T extends string>(
  options: Option<T>[],
  value: T,
): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

/** "Any" for an empty list, as the Windows dialog shows it. */
export function listOrAny(
  values: readonly string[],
  labels?: Option<string>[],
): string {
  if (values.length === 0) return 'Any';
  return values
    .map((value) => (labels ? labelOf(labels, value) : value))
    .join(', ');
}

/** Values of a new rule, matching the API defaults. */
export const NEW_RULE: Required<RuleCreate> = {
  displayName: '',
  description: null,
  enabled: true,
  direction: 'inbound',
  action: 'allow',
  program: null,
  service: null,
  protocol: 'any',
  localPorts: [],
  remotePorts: [],
  icmpTypes: [],
  localAddressMode: 'any',
  remoteAddressMode: 'any',
  profiles: [],
  interfaceTypes: [],
  edgeTraversal: 'block',
};
