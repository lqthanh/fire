import {
  ConflictException,
  NotFoundException,
  PreconditionFailedException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { UserProfile } from '../../users/user-profile.entity.js';
import { UuidEntity } from '../database/base.entity.js';
import type { BaseRepository } from '../database/base.repository.js';
import { BaseCrudService, toAuditResponse } from './base-crud.service.js';

class Item extends UuidEntity {
  name: string;
}

interface ItemResponse {
  id: string;
  name: string;
  version: number;
}

class ItemService extends BaseCrudService<
  Item,
  { name: string },
  { name?: string },
  ItemResponse
> {
  protected readonly resourceName = 'Item';
  constructor(repository: BaseRepository<Item>) {
    super(repository);
  }
  protected toResponse(item: Item): ItemResponse {
    return { id: item.id, name: item.name, version: item.version };
  }
}

function item(overrides: Partial<Item> = {}): Item {
  return Object.assign(new Item(), {
    id: 'a',
    name: 'one',
    createdBy: 'u',
    creator: Object.assign(new UserProfile(), {
      id: 'u',
      username: 'alice',
      displayName: 'Alice',
    }),
    createdOn: new Date('2026-01-01T00:00:00Z'),
    updatedBy: 'u',
    updater: null,
    updatedOn: new Date('2026-01-02T00:00:00Z'),
    version: 1,
    ...overrides,
  });
}

function postgresError(code: string): QueryFailedError {
  return new QueryFailedError(
    'query',
    [],
    Object.assign(new Error('pg'), { code }),
  );
}

describe('BaseCrudService', () => {
  const repository = {
    findById: vi.fn(),
    findPage: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const service = new ItemService(
    repository as unknown as BaseRepository<Item>,
  );

  beforeEach(() => vi.resetAllMocks());

  it('lists a page, passing sorting through as the order', async () => {
    repository.findPage.mockResolvedValue({ items: [item()], total: 1 });
    await expect(
      service.list({
        page: 2,
        limit: 10,
        sort: [{ field: 'name', direction: 'DESC' }],
      }),
    ).resolves.toEqual({
      items: [{ id: 'a', name: 'one', version: 1 }],
      page: 2,
      limit: 10,
      total: 1,
    });
    expect(repository.findPage).toHaveBeenCalledWith({
      page: 2,
      limit: 10,
      where: undefined,
      order: { name: 'DESC' },
    });
  });

  it('answers 404 for a missing row', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('answers 409 for a unique or foreign-key violation', async () => {
    repository.create.mockRejectedValue(postgresError('23505'));
    await expect(service.create({ name: 'one' })).rejects.toThrow(
      ConflictException,
    );
    repository.delete.mockRejectedValue(postgresError('23503'));
    await expect(service.remove('a')).rejects.toThrow(ConflictException);
  });

  it('lets other database errors through', async () => {
    repository.create.mockRejectedValue(postgresError('57P01'));
    await expect(service.create({ name: 'one' })).rejects.toThrow(
      QueryFailedError,
    );
  });

  it('maps write outcomes to the updated resource, 404 or 412', async () => {
    repository.update.mockResolvedValueOnce({
      status: 'ok',
      entity: item({ name: 'two', version: 2 }),
    });
    await expect(service.update('a', { name: 'two' }, 1)).resolves.toEqual({
      id: 'a',
      name: 'two',
      version: 2,
    });
    expect(repository.update).toHaveBeenCalledWith('a', { name: 'two' }, 1);

    repository.update.mockResolvedValueOnce({ status: 'not_found' });
    await expect(service.update('a', { name: 'two' })).rejects.toThrow(
      NotFoundException,
    );

    repository.update.mockResolvedValueOnce({ status: 'version_mismatch' });
    await expect(service.update('a', { name: 'two' }, 1)).rejects.toThrow(
      PreconditionFailedException,
    );
  });

  it('serializes audit fields', () => {
    expect(toAuditResponse(item())).toEqual({
      createdBy: { id: 'u', username: 'alice', displayName: 'Alice' },
      createdOn: '2026-01-01T00:00:00.000Z',
      // No profile row yet: the id is still returned.
      updatedBy: { id: 'u', username: null, displayName: null },
      updatedOn: '2026-01-02T00:00:00.000Z',
      version: 1,
    });
  });
});
