import { Check, Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { UuidEntity } from '../common/database/base.entity.js';
import { Rule } from './rule.entity.js';

export const ADDRESS_SIDES = ['local', 'remote'] as const;
export type AddressSide = (typeof ADDRESS_SIDES)[number];

/**
 * One entry of a rule's Scope tab: `side` picks `-LocalAddress` or
 * `-RemoteAddress`. `address` is stored in canonical form (see
 * `parseFirewallAddress`), so the unique constraint also catches the same
 * address written differently.
 */
@Entity()
@Unique('UQ_rule_address_rule_side_address', ['ruleId', 'side', 'address'])
@Check('CHK_rule_address_side', `"side" IN ('local', 'remote')`)
@Check('CHK_rule_address_chars', `"address" ~ '^[0-9A-Za-z.:/-]+$'`)
// Keywords (letters only: DNS, LocalSubnet, ...) are for remote addresses.
@Check(
  'CHK_rule_address_local_keyword',
  `"side" <> 'local' OR "address" !~ '^[A-Za-z]+$'`,
)
export class RuleAddress extends UuidEntity {
  @Column({ type: 'uuid' })
  ruleId: string;

  /** Eager: responses show the rule's name next to its id. */
  @ManyToOne(() => Rule, { onDelete: 'CASCADE', nullable: false, eager: true })
  @JoinColumn({ name: 'rule_id' })
  rule?: Rule;

  @Column({ type: 'varchar', length: 16 })
  side: AddressSide;

  @Column({ type: 'varchar', length: 100 })
  address: string;
}
