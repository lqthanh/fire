import {
  ConflictException,
  NotFoundException,
  PreconditionFailedException,
} from '@nestjs/common';
import type { FindOptionsOrder, FindOptionsWhere } from 'typeorm';
import type { UserProfile } from '../../users/user-profile.entity.js';
import type { BaseEntity, EntityId } from '../database/base.entity.js';
import type {
  BaseRepository,
  EntityChanges,
  EntityInput,
  WriteResult,
} from '../database/base.repository.js';
import {
  PostgresErrorCode,
  postgresErrorCode,
} from '../database/postgres-errors.js';
import { problemBody } from '../http/problem.js';
import type { ListQuery, Page } from './crud.schemas.js';

/** What every resource returns: its id and version (sent as the ETag). */
export interface ResourceResponse<TId extends EntityId = EntityId> {
  id: TId;
  version: number;
}

function toUserRef(id: string | null, profile: UserProfile | null | undefined) {
  if (!id) return null;
  return {
    id,
    username: profile?.username ?? null,
    displayName: profile?.displayName ?? null,
  };
}

/** The audit part of a response, from an entity. */
export function toAuditResponse(entity: BaseEntity<EntityId>) {
  return {
    createdBy: toUserRef(entity.createdBy, entity.creator),
    createdOn: entity.createdOn.toISOString(),
    updatedBy: toUserRef(entity.updatedBy, entity.updater),
    updatedOn: entity.updatedOn.toISOString(),
    version: entity.version,
  };
}

/**
 * CRUD rules shared by every resource: 404 for a missing row, 409 for a
 * unique or foreign-key violation, 412 for a stale version. Knows nothing
 * about HTTP requests. Extend it per resource:
 *
 * - `toResponse()` (required) maps an entity to what the API returns.
 * - `toEntityInput()` / `toEntityChanges()` map request bodies to columns.
 * - `buildWhere()` turns a resource's list filters into a `where`.
 * - Override `create()`, `update()`, ... to add rules around `super`.
 */
export abstract class BaseCrudService<
  E extends BaseEntity<TId>,
  TCreate,
  TUpdate,
  TResponse extends ResourceResponse<TId>,
  TQuery extends ListQuery = ListQuery,
  TId extends EntityId = E['id'],
> {
  /** Used in error messages: "Rule not found". */
  protected abstract readonly resourceName: string;

  protected constructor(
    protected readonly repository: BaseRepository<E, TId>,
  ) {}

  protected abstract toResponse(entity: E): TResponse;

  protected toEntityInput(input: TCreate): EntityInput<E> {
    return input as EntityInput<E>;
  }

  protected toEntityChanges(input: TUpdate): EntityChanges<E> {
    return input as EntityChanges<E>;
  }

  protected buildWhere(
    _query: TQuery,
  ): FindOptionsWhere<E> | FindOptionsWhere<E>[] | undefined {
    return undefined;
  }

  async list(query: TQuery): Promise<Page<TResponse>> {
    const order = Object.fromEntries(
      query.sort.map(({ field, direction }) => [field, direction]),
    );
    const { items, total } = await this.repository.findPage({
      page: query.page,
      limit: query.limit,
      where: this.buildWhere(query),
      order: order as FindOptionsOrder<E>,
    });
    return {
      items: items.map((entity) => this.toResponse(entity)),
      page: query.page,
      limit: query.limit,
      total,
    };
  }

  async findOne(id: TId): Promise<TResponse> {
    const entity = await this.repository.findById(id);
    if (!entity) throw this.notFound();
    return this.toResponse(entity);
  }

  async create(input: TCreate): Promise<TResponse> {
    const entity = await this.write(() =>
      this.repository.create(this.toEntityInput(input)),
    );
    return this.toResponse(entity);
  }

  async update(
    id: TId,
    input: TUpdate,
    expectedVersion?: number,
  ): Promise<TResponse> {
    const result = await this.write(() =>
      this.repository.update(id, this.toEntityChanges(input), expectedVersion),
    );
    return this.toResponse(this.unwrap(result));
  }

  async remove(id: TId, expectedVersion?: number): Promise<void> {
    this.unwrap(
      await this.write(() => this.repository.delete(id, expectedVersion)),
    );
  }

  protected notFound(): NotFoundException {
    return new NotFoundException(`${this.resourceName} not found`);
  }

  protected unwrap<T>(result: WriteResult<T>): T {
    switch (result.status) {
      case 'ok':
        return result.entity;
      case 'not_found':
        throw this.notFound();
      case 'version_mismatch':
        throw new PreconditionFailedException(
          problemBody(
            'version_mismatch',
            `${this.resourceName} was changed by someone else: reload it and retry`,
          ),
        );
    }
  }

  /** Maps constraint violations to 409 instead of pre-checking, which races. */
  protected async write<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      switch (postgresErrorCode(error)) {
        case PostgresErrorCode.UniqueViolation:
          throw new ConflictException(
            problemBody('duplicate', `${this.resourceName} already exists`),
          );
        case PostgresErrorCode.ForeignKeyViolation:
          throw new ConflictException(
            problemBody(
              'in_use',
              `${this.resourceName} references, or is referenced by, other records`,
            ),
          );
        default:
          throw error;
      }
    }
  }
}
