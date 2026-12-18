import { z } from 'zod';

/** `uuid` path parameter. */
export const uuidIdSchema = z.uuid();
/** Positive integer path parameter. */
export const intIdSchema = z.coerce
  .number()
  .int()
  .positive()
  .max(2_147_483_647);

/**
 * `?sort=name,-createdOn`: comma-separated fields, `-` for descending.
 * Only the listed fields are accepted, so clients can't sort by anything unindexed.
 */
export function sortSchema<const F extends string>(
  fields: readonly [F, ...F[]],
) {
  const allowed = new Set<string>(fields);
  return z
    .string()
    .optional()
    .transform((value, ctx) => {
      const sort: { field: F; direction: 'ASC' | 'DESC' }[] = [];
      for (const raw of (value ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)) {
        const descending = raw.startsWith('-');
        const field = descending ? raw.slice(1) : raw;
        if (!allowed.has(field)) {
          ctx.addIssue({
            code: 'custom',
            message: `Cannot sort by "${field}". Allowed: ${fields.join(', ')}`,
          });
          return z.NEVER;
        }
        sort.push({
          field: field as F,
          direction: descending ? 'DESC' : 'ASC',
        });
      }
      return sort;
    })
    .meta({
      description: `Comma-separated fields, prefix with "-" for descending. Allowed: ${fields.join(', ')}`,
    });
}

/**
 * Query string of a list endpoint: paging and sorting. Extend it with a
 * resource's own filters: `listQuerySchema(['name']).extend({ enabled: z.stringbool().optional() })`.
 */
export function listQuerySchema<const F extends string>(
  sortableFields: readonly [F, ...F[]],
) {
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: sortSchema(sortableFields),
  });
}

export type ListQuery<F extends string = string> = {
  page: number;
  limit: number;
  sort: { field: F; direction: 'ASC' | 'DESC' }[];
};

/**
 * A `true` / `false` query parameter. Documented as that enum (not
 * `z.stringbool()`'s free string), so generated clients type it.
 */
export const booleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

/** A user as shown in responses: id (Keycloak `sub`) plus names from `user_profile`. */
export const userRefSchema = z
  .object({
    id: z.string(),
    username: z.string().nullable(),
    displayName: z.string().nullable(),
  })
  .meta({ id: 'UserRef' });

/** Audit fields every resource returns. */
export const auditResponseSchema = z.object({
  createdBy: userRefSchema.nullable(),
  createdOn: z.iso.datetime(),
  updatedBy: userRefSchema.nullable(),
  updatedOn: z.iso.datetime(),
  version: z.int(),
});

/** Body of a list response. */
export function pageResponseSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    page: z.int(),
    limit: z.int(),
    total: z.int(),
  });
}

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

type PatchShape<S extends z.ZodRawShape> = {
  [K in keyof S]: z.ZodOptional<
    S[K] extends z.ZodDefault<infer Inner> ? Inner : S[K]
  >;
};

/**
 * PATCH body from a create body: every field optional, defaults removed
 * (with `.partial()`, `{ "name": "x" }` would also reset every defaulted
 * field), unknown keys rejected, and an empty body refused.
 */
export function patchSchema<S extends z.ZodRawShape>(create: z.ZodObject<S>) {
  const shape = Object.fromEntries(
    Object.entries(create.shape).map(([key, field]) => [
      key,
      z.optional(
        field instanceof z.ZodDefault ? (field.unwrap() as z.ZodType) : field,
      ),
    ]),
  ) as PatchShape<S>;
  return z.strictObject(shape).refine((body) => Object.keys(body).length > 0, {
    message: 'Nothing to update',
  });
}
