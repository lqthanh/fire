import { Check, Column, Entity } from 'typeorm';
import { UuidEntity } from '../common/database/base.entity.js';

export const DIRECTIONS = ['inbound', 'outbound'] as const;
export const ACTIONS = ['allow', 'block'] as const;
export const ADDRESS_MODES = ['any', 'specific'] as const;
export const PROFILES = ['domain', 'private', 'public'] as const;
export const INTERFACE_TYPES = ['wired', 'wireless', 'remote-access'] as const;
export const EDGE_TRAVERSALS = [
  'block',
  'allow',
  'defer-user',
  'defer-app',
] as const;

export type Direction = (typeof DIRECTIONS)[number];
export type Action = (typeof ACTIONS)[number];
export type AddressMode = (typeof ADDRESS_MODES)[number];
export type Profile = (typeof PROFILES)[number];
export type InterfaceType = (typeof INTERFACE_TYPES)[number];
export type EdgeTraversal = (typeof EDGE_TRAVERSALS)[number];

const oneOf = (column: string, values: readonly string[]) =>
  `"${column}" IN (${values.map((v) => `'${v}'`).join(', ')})`;

/**
 * One Windows Firewall rule. On Windows it is named `FIRE-<id>` (`-Name`)
 * and shown as `display_name` (`-DisplayName`). Empty lists mean "any".
 * Addresses for `specific` scopes live in `rule_address`.
 */
@Entity()
@Check('CHK_rule_direction', oneOf('direction', DIRECTIONS))
@Check('CHK_rule_action', oneOf('action', ACTIONS))
@Check(
  'CHK_rule_local_address_mode',
  oneOf('local_address_mode', ADDRESS_MODES),
)
@Check(
  'CHK_rule_remote_address_mode',
  oneOf('remote_address_mode', ADDRESS_MODES),
)
@Check('CHK_rule_edge_traversal', oneOf('edge_traversal', EDGE_TRAVERSALS))
export class Rule extends UuidEntity {
  // General
  @Column({ type: 'varchar', length: 255, unique: true })
  displayName: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ default: true })
  enabled: boolean;

  @Column({ type: 'varchar', length: 16 })
  direction: Direction;

  @Column({ type: 'varchar', length: 16 })
  action: Action;

  // Programs and Services
  /** Full path of the executable (`-Program`); null: all programs. */
  @Column({ type: 'varchar', length: 1024, nullable: true })
  program: string | null;

  /** Short name of the Windows service (`-Service`); null: all services. */
  @Column({ type: 'varchar', length: 256, nullable: true })
  service: string | null;

  // Protocols and Ports
  /** `any`, `tcp`, `udp`, `icmpv4`, `icmpv6`, or another protocol number (0-255). */
  @Column({ type: 'varchar', length: 16, default: 'any' })
  protocol: string;

  @Column({ type: 'text', array: true, default: '{}' })
  localPorts: string[];

  @Column({ type: 'text', array: true, default: '{}' })
  remotePorts: string[];

  /** `type` or `type:code`. */
  @Column({ type: 'text', array: true, default: '{}' })
  icmpTypes: string[];

  // Scope
  @Column({ type: 'varchar', length: 16, default: 'any' })
  localAddressMode: AddressMode;

  @Column({ type: 'varchar', length: 16, default: 'any' })
  remoteAddressMode: AddressMode;

  // Advanced
  @Column({ type: 'text', array: true, default: '{}' })
  profiles: Profile[];

  @Column({ type: 'text', array: true, default: '{}' })
  interfaceTypes: InterfaceType[];

  @Column({ type: 'varchar', length: 16, default: 'block' })
  edgeTraversal: EdgeTraversal;
}
