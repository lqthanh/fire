import { z } from 'zod';
import { listQuerySchema, patchSchema } from './crud.schemas.js';

describe('patchSchema', () => {
  const create = z.strictObject({
    name: z.string().min(1),
    enabled: z.boolean().default(true),
  });
  const patch = patchSchema(create);

  it('keeps only the fields that are sent: defaults are not applied', () => {
    expect(patch.parse({ name: 'x' })).toEqual({ name: 'x' });
  });

  it('still validates the fields that are sent', () => {
    expect(patch.safeParse({ name: '' }).success).toBe(false);
    expect(patch.safeParse({ enabled: null }).success).toBe(false);
  });

  it('rejects unknown keys and an empty body', () => {
    expect(patch.safeParse({ id: 'abc' }).success).toBe(false);
    expect(patch.safeParse({}).success).toBe(false);
  });
});

describe('listQuerySchema', () => {
  const query = listQuerySchema(['name', 'createdOn']);

  it('applies paging defaults', () => {
    expect(query.parse({})).toEqual({ page: 1, limit: 20, sort: [] });
  });

  it('parses sort fields and directions', () => {
    expect(query.parse({ sort: 'name,-createdOn' }).sort).toEqual([
      { field: 'name', direction: 'ASC' },
      { field: 'createdOn', direction: 'DESC' },
    ]);
  });

  it('rejects unknown sort fields and out-of-range paging', () => {
    expect(query.safeParse({ sort: 'version' }).success).toBe(false);
    expect(query.safeParse({ limit: '101' }).success).toBe(false);
    expect(query.safeParse({ page: '0' }).success).toBe(false);
  });
});
