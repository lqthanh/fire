import { z } from 'zod';
import { hasNameChars } from '../../lib/input-rules';
import type { ListRulesData } from '../../api/generated';

/** The list's state lives in the URL, so it survives reloads and can be shared. */
export const rulesSearchSchema = z.object({
  page: z.coerce.number().int().min(1).catch(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).catch(20).default(20),
  sort: z.string().max(100).optional().catch(undefined),
  // A search the API would refuse (a hand-edited URL) is dropped.
  search: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine(hasNameChars)
    .optional()
    .catch(undefined),
  direction: z.enum(['inbound', 'outbound']).optional().catch(undefined),
  action: z.enum(['allow', 'block']).optional().catch(undefined),
  // A boolean: the router writes `?enabled=false` and reads it back as false.
  enabled: z.boolean().optional().catch(undefined),
});

export type RulesSearch = z.infer<typeof rulesSearchSchema>;

export function toListRulesQuery(
  search: RulesSearch,
): NonNullable<ListRulesData['query']> {
  return {
    page: search.page,
    limit: search.limit,
    sort: search.sort || '-updatedOn',
    search: search.search?.trim() || undefined,
    direction: search.direction,
    action: search.action,
    enabled:
      search.enabled === undefined
        ? undefined
        : search.enabled
          ? 'true'
          : 'false',
  };
}
