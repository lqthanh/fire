import { z } from 'zod';
import {
  auditResponseSchema,
  booleanQuerySchema,
  listQuerySchema,
  patchSchema,
} from '../common/crud/crud.schemas.js';
import {
  ACTIONS,
  ADDRESS_MODES,
  DIRECTIONS,
  EDGE_TRAVERSALS,
  INTERFACE_TYPES,
  PROFILES,
  PROTOCOLS,
} from './rule.entity.js';

/** Local port keywords of the Windows "Local port" list, canonical spelling. */
export const LOCAL_PORT_KEYWORDS = [
  'RPC',
  'RPCEPMap',
  'IPHTTPSIn',
  'IPHTTPSOut',
  'Teredo',
  'PlayToDiscovery',
] as const;
const localPortKeywords = new Map(
  LOCAL_PORT_KEYWORDS.map((k) => [k.toLowerCase(), k]),
);

function portSchema(keywords: Map<string, string>) {
  return z
    .string()
    .trim()
    .transform((value, ctx) => {
      const keyword = keywords.get(value.toLowerCase());
      if (keyword) return keyword;
      const match = /^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/.exec(value);
      const start = Number(match?.[1]);
      const end = match?.[2] === undefined ? start : Number(match[2]);
      if (!match || start < 1 || end > 65535 || start > end) {
        ctx.addIssue({
          code: 'custom',
          message: `Invalid port "${value}": expected 1-65535 or a range a-b`,
        });
        return z.NEVER;
      }
      return start === end ? String(start) : `${start}-${end}`;
    });
}

/** A list without duplicates (after normalization), at most `max` items. */
function setOf<T extends z.ZodType<string>>(item: T, max = 100) {
  return z
    .array(item)
    .max(max)
    .transform((values) => [...new Set(values)]);
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => value || null);

const ruleFields = {
  displayName: z.string().trim().min(1).max(255),
  description: optionalText(10_000).default(null),
  enabled: z.boolean().default(true),
  direction: z.enum(DIRECTIONS),
  action: z.enum(ACTIONS),
  protocol: z.enum(PROTOCOLS),
  localPorts: setOf(portSchema(localPortKeywords)).default([]),
  remotePorts: setOf(portSchema(new Map())).default([]),
  localAddressMode: z.enum(ADDRESS_MODES).default('any'),
  remoteAddressMode: z.enum(ADDRESS_MODES).default('any'),
  profiles: setOf(z.enum(PROFILES)).default([]),
  interfaceTypes: setOf(z.enum(INTERFACE_TYPES)).default([]),
  edgeTraversal: z.enum(EDGE_TRAVERSALS).default('block'),
};

export type RuleShape = {
  direction: string;
  edgeTraversal: string;
};

/**
 * Rules that span several fields, as Windows enforces them. Checked on the
 * create body, and on the merged row for a PATCH.
 */
export function ruleProblems(
  rule: RuleShape,
): { path: keyof RuleShape; message: string }[] {
  const problems: { path: keyof RuleShape; message: string }[] = [];
  if (rule.edgeTraversal !== 'block' && rule.direction !== 'inbound') {
    problems.push({
      path: 'edgeTraversal',
      message: 'Edge traversal applies to inbound rules only',
    });
  }
  return problems;
}

const createObject = z.strictObject(ruleFields);

export const createRuleSchema = createObject
  .superRefine((rule, ctx) => {
    for (const { path, message } of ruleProblems(rule))
      ctx.addIssue({ code: 'custom', path: [path], message });
  })
  .meta({ id: 'RuleCreate' });
export type CreateRule = z.infer<typeof createRuleSchema>;

/** Cross-field rules are checked by the service on the merged row. */
export const updateRuleSchema = patchSchema(createObject).meta({
  id: 'RuleUpdate',
});
export type UpdateRule = z.infer<typeof updateRuleSchema>;

export const ruleResponseSchema = z
  .object({
    id: z.uuid(),
    displayName: z.string(),
    description: z.string().nullable(),
    enabled: z.boolean(),
    direction: z.enum(DIRECTIONS),
    action: z.enum(ACTIONS),
    protocol: z.enum(PROTOCOLS),
    localPorts: z.array(z.string()),
    remotePorts: z.array(z.string()),
    localAddressMode: z.enum(ADDRESS_MODES),
    remoteAddressMode: z.enum(ADDRESS_MODES),
    profiles: z.array(z.enum(PROFILES)),
    interfaceTypes: z.array(z.enum(INTERFACE_TYPES)),
    edgeTraversal: z.enum(EDGE_TRAVERSALS),
  })
  .extend(auditResponseSchema.shape)
  .meta({ id: 'Rule' });
export type RuleResponse = z.infer<typeof ruleResponseSchema>;

export const ruleListQuerySchema = listQuerySchema([
  'displayName',
  'direction',
  'action',
  'enabled',
  'createdOn',
  'updatedOn',
]).extend({
  search: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .optional()
    .meta({ description: 'Part of the display name' }),
  direction: z.enum(DIRECTIONS).optional(),
  action: z.enum(ACTIONS).optional(),
  enabled: booleanQuerySchema.optional(),
});
export type RuleListQuery = z.infer<typeof ruleListQuerySchema>;
