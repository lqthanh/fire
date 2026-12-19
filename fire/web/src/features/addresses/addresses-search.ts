import { z } from 'zod';
import { hasAddressChars } from '../../lib/input-rules';

export const addressesSearchSchema = z.object({
  page: z.coerce.number().int().min(1).catch(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).catch(20).default(20),
  sort: z.string().max(100).optional().catch(undefined),
  // A search the API would refuse (a hand-edited URL) is dropped.
  search: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine(hasAddressChars)
    .optional()
    .catch(undefined),
  side: z.enum(['local', 'remote']).optional().catch(undefined),
  mine: z.boolean().optional().catch(undefined),
  ruleId: z.uuid().optional().catch(undefined),
});

export type AddressesSearch = z.infer<typeof addressesSearchSchema>;
