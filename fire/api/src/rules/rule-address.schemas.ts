import { z } from 'zod';
import {
  auditResponseSchema,
  booleanQuerySchema,
  listQuerySchema,
  patchSchema,
} from '../common/crud/crud.schemas.js';
import {
  InvalidAddressError,
  parseFirewallAddress,
} from './firewall-address.js';
import { ADDRESS_SIDES } from './rule-address.entity.js';

/**
 * Characters an address can be written with: digits, hex letters (IPv6),
 * `.` `:` `/` `-` and spaces around a range's `-`. Checked before the parser,
 * so nothing else ever reaches it, the database or a command.
 */
export const ADDRESS_INPUT_PATTERN = /^[0-9A-Fa-f.:/ -]+$/;
const ADDRESS_CHARS_MESSAGE =
  'Use only digits, a-f (IPv6), ".", ":", "/" and "-"';

/** Validates and canonicalizes an address: `10.0.0.1/32` -> `10.0.0.1`. */
export const firewallAddressSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(ADDRESS_INPUT_PATTERN, ADDRESS_CHARS_MESSAGE)
  .transform((value, ctx) => {
    try {
      return parseFirewallAddress(value).value;
    } catch (error) {
      if (!(error instanceof InvalidAddressError)) throw error;
      ctx.addIssue({ code: 'custom', message: error.message });
      return z.NEVER;
    }
  })
  .meta({
    description:
      'An IP (203.0.113.10), a subnet (198.51.100.0/24 or /255.255.255.0) or a range (10.0.0.1-10.0.0.50)',
  });

const createObject = z.strictObject({
  ruleId: z.uuid(),
  side: z.enum(ADDRESS_SIDES).default('remote'),
  address: firewallAddressSchema,
});

export const createRuleAddressSchema = createObject.meta({
  id: 'RuleAddressCreate',
});
export type CreateRuleAddress = z.infer<typeof createRuleAddressSchema>;

/** An address stays on its rule: move it by deleting and adding. */
export const updateRuleAddressSchema = patchSchema(
  createObject.omit({ ruleId: true }),
).meta({ id: 'RuleAddressUpdate' });
export type UpdateRuleAddress = z.infer<typeof updateRuleAddressSchema>;

export const ruleAddressResponseSchema = z
  .object({
    id: z.uuid(),
    ruleId: z.uuid(),
    ruleDisplayName: z.string().nullable(),
    side: z.enum(ADDRESS_SIDES),
    address: z.string(),
    kind: z.enum(['ip', 'subnet', 'range']),
  })
  .extend(auditResponseSchema.shape)
  .meta({ id: 'RuleAddress' });
export type RuleAddressResponse = z.infer<typeof ruleAddressResponseSchema>;

export const ruleAddressListQuerySchema = listQuerySchema([
  'address',
  'side',
  'createdOn',
]).extend({
  search: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(ADDRESS_INPUT_PATTERN, ADDRESS_CHARS_MESSAGE)
    .optional()
    .meta({ description: 'Part of the address' }),
  ruleId: z.uuid().optional(),
  side: z.enum(ADDRESS_SIDES).optional(),
  mine: booleanQuerySchema
    .optional()
    .meta({ description: 'Only addresses registered by the caller' }),
});
export type RuleAddressListQuery = z.infer<typeof ruleAddressListQuerySchema>;
