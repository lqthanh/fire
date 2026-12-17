import { AuthenticationContext } from '@nestjs/authentication';
import type {
  DeepPartial,
  EntityManager,
  FindOptionsOrder,
  FindOptionsWhere,
  QueryDeepPartialEntity,
  Repository,
} from 'typeorm';
import type { BaseEntity, EntityId } from './base.entity.js';

/** Fields the repository owns: callers can't set them through create or update. */
export type ManagedField =
  'id' | 'createdBy' | 'createdOn' | 'updatedBy' | 'updatedOn' | 'version';

export type EntityInput<E> = Omit<DeepPartial<E>, ManagedField>;
export type EntityChanges<E> = Omit<QueryDeepPartialEntity<E>, ManagedField>;

export interface PageRequest<E> {
  /** 1-based page number. */
  page: number;
  limit: number;
  where?: FindOptionsWhere<E> | FindOptionsWhere<E>[];
  order?: FindOptionsOrder<E>;
}

export interface PageResult<E> {
  items: E[];
  total: number;
}

/** Outcome of a write guarded by an id and, optionally, an expected version. */
export type WriteResult<E> =
  | { status: 'ok'; entity: E }
  | { status: 'not_found' }
  | { status: 'version_mismatch' };

/**
 * Generic data access for one entity: paging, lookup by id, and writes that
 * stamp the audit columns. Holds queries only; HTTP and business rules live
 * in services. Extend it per entity and add that entity's own queries:
 *
 * ```ts
 * @Injectable()
 * export class RuleRepository extends BaseRepository<Rule> {
 *   constructor(@InjectRepository(Rule) repository: Repository<Rule>, auth: AuthenticationContext) {
 *     super(repository, auth);
 *   }
 * }
 * ```
 */
export abstract class BaseRepository<
  E extends BaseEntity<TId>,
  TId extends EntityId = E['id'],
> {
  protected constructor(
    protected readonly repository: Repository<E>,
    private readonly auth: AuthenticationContext,
  ) {}

  /** The same repository bound to a transaction: `dataSource.transaction((m) => repo.with(m).create(...))`. */
  with(manager: EntityManager): this {
    const bound = Object.create(this) as this;
    Object.defineProperty(bound, 'repository', {
      value: manager.getRepository(this.repository.target),
    });
    return bound;
  }

  findById(id: TId): Promise<E | null> {
    return this.repository.findOneBy(this.byId(id));
  }

  async exists(id: TId): Promise<boolean> {
    return this.repository.existsBy(this.byId(id));
  }

  async findPage({
    page,
    limit,
    where,
    order,
  }: PageRequest<E>): Promise<PageResult<E>> {
    const [items, total] = await this.repository.findAndCount({
      where,
      // A stable order: the id breaks ties so pages never overlap.
      order: {
        ...order,
        id: (order as { id?: 'ASC' | 'DESC' } | undefined)?.id ?? 'ASC',
      } as FindOptionsOrder<E>,
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total };
  }

  /** Inserts one row. Unique and foreign-key violations propagate as `QueryFailedError`. */
  async create(input: EntityInput<E>): Promise<E> {
    const actor = this.actorId();
    const entity = this.repository.create({
      ...input,
      createdBy: actor,
      updatedBy: actor,
    } as DeepPartial<E>);
    const saved = await this.repository.save(entity);
    // Read it back: save() doesn't load relations (creator, updater).
    return (await this.findById(saved.id)) ?? saved;
  }

  /**
   * One `UPDATE ... WHERE id = ? [AND version = ?]`: never reads then saves,
   * so a concurrent delete can't be undone. `updated_on` and `version` are
   * bumped by TypeORM.
   */
  async update(
    id: TId,
    changes: EntityChanges<E>,
    expectedVersion?: number,
  ): Promise<WriteResult<E>> {
    const result = await this.repository.update(
      this.guard(id, expectedVersion),
      {
        ...changes,
        updatedBy: this.actorId(),
      } as QueryDeepPartialEntity<E>,
    );

    if (!result.affected) return this.missOutcome(id, expectedVersion);
    const entity = await this.findById(id);
    return entity ? { status: 'ok', entity } : { status: 'not_found' };
  }

  async delete(
    id: TId,
    expectedVersion?: number,
  ): Promise<WriteResult<{ id: TId }>> {
    const result = await this.repository.delete(
      this.guard(id, expectedVersion),
    );
    if (!result.affected) return this.missOutcome(id, expectedVersion);
    return { status: 'ok', entity: { id } };
  }

  /** Keycloak `sub` of the caller, or null outside a request (migrations, jobs). */
  protected actorId(): string | null {
    return this.auth.user?.id ?? null;
  }

  protected byId(id: TId): FindOptionsWhere<E> {
    return { id } as FindOptionsWhere<E>;
  }

  private guard(id: TId, expectedVersion?: number): FindOptionsWhere<E> {
    return (
      expectedVersion === undefined
        ? this.byId(id)
        : { ...this.byId(id), version: expectedVersion }
    ) as FindOptionsWhere<E>;
  }

  /** Nothing matched: the row is gone, or it exists with another version. */
  private async missOutcome(
    id: TId,
    expectedVersion?: number,
  ): Promise<{ status: 'not_found' | 'version_mismatch' }> {
    if (expectedVersion !== undefined && (await this.exists(id)))
      return { status: 'version_mismatch' };
    return { status: 'not_found' };
  }
}
