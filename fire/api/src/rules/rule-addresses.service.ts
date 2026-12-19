import {
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { ILike, type FindOptionsWhere } from 'typeorm';
import {
  BaseCrudService,
  toAuditResponse,
} from '../common/crud/base-crud.service.js';
import { escapeLike } from '../common/database/escape-like.js';
import { problemBody } from '../common/http/problem.js';
import { RequestValidationException } from '../common/http/request-validation.exception.js';
import { addressKind } from './firewall-address.js';
import type { AddressSide, RuleAddress } from './rule-address.entity.js';
import { RuleAddressRepository } from './rule-address.repository.js';
import type {
  CreateRuleAddress,
  RuleAddressListQuery,
  RuleAddressResponse,
  UpdateRuleAddress,
} from './rule-address.schemas.js';
import {
  isAddressKeyword,
  LOCAL_KEYWORD_MESSAGE,
} from './rule-address.schemas.js';
import { RuleRepository } from './rule.repository.js';
import { RULE_ADMIN } from './roles.js';

@Injectable()
export class RuleAddressesService extends BaseCrudService<
  RuleAddress,
  CreateRuleAddress,
  UpdateRuleAddress,
  RuleAddressResponse,
  RuleAddressListQuery
> {
  protected readonly resourceName = 'Rule address';

  constructor(
    repository: RuleAddressRepository,
    private readonly rules: RuleRepository,
    private readonly auth: AuthenticationContext,
  ) {
    super(repository);
  }

  override async create(
    input: CreateRuleAddress,
  ): Promise<RuleAddressResponse> {
    await this.assertSideIsSpecific(input.ruleId, input.side);
    return super.create(input);
  }

  override async update(
    id: string,
    input: UpdateRuleAddress,
    expectedVersion?: number,
  ): Promise<RuleAddressResponse> {
    const current = await this.findOwned(id);
    const side = input.side ?? current.side;
    if (
      side === 'local' &&
      isAddressKeyword(input.address ?? current.address)
    ) {
      throw new RequestValidationException([
        { path: 'address', message: LOCAL_KEYWORD_MESSAGE },
      ]);
    }
    if (input.side && input.side !== current.side) {
      await this.assertSideIsSpecific(current.ruleId, input.side);
    }
    return super.update(id, input, expectedVersion ?? current.version);
  }

  /** Rule admins remove any address; registrars only the ones they added. */
  override async remove(id: string, expectedVersion?: number): Promise<void> {
    const current = await this.findOwned(id);
    await super.remove(id, expectedVersion ?? current.version);
  }

  protected toResponse(address: RuleAddress): RuleAddressResponse {
    return {
      id: address.id,
      ruleId: address.ruleId,
      ruleDisplayName: address.rule?.displayName ?? null,
      side: address.side,
      address: address.address,
      kind: addressKind(address.address),
      ...toAuditResponse(address),
    };
  }

  protected buildWhere(
    query: RuleAddressListQuery,
  ): FindOptionsWhere<RuleAddress> {
    return {
      ...(query.search && {
        address: ILike(`%${escapeLike(query.search)}%`),
      }),
      ...(query.ruleId && { ruleId: query.ruleId }),
      ...(query.side && { side: query.side }),
      ...(query.mine && { createdBy: this.auth.requireUser().id }),
    };
  }

  /** Loads the address and checks the caller may change it. */
  private async findOwned(id: string): Promise<RuleAddress> {
    const address = await this.repository.findById(id);
    if (!address) throw this.notFound();
    const user = this.auth.requireUser();
    if (!user.roles.includes(RULE_ADMIN) && address.createdBy !== user.id) {
      throw new ForbiddenException(
        problemBody(
          'not_owner',
          'Only rule admins can change addresses registered by others',
        ),
      );
    }
    return address;
  }

  /** Addresses only make sense on a side whose scope is "These IP addresses". */
  private async assertSideIsSpecific(
    ruleId: string,
    side: AddressSide,
  ): Promise<void> {
    const rule = await this.rules.findById(ruleId);
    if (!rule)
      throw new UnprocessableEntityException(
        problemBody('rule_not_found', `Rule ${ruleId} does not exist`),
      );
    const mode =
      side === 'local' ? rule.localAddressMode : rule.remoteAddressMode;
    if (mode !== 'specific') {
      throw new UnprocessableEntityException(
        problemBody(
          'address_scope_any',
          `The rule's ${side} address scope is "any": set ${side}AddressMode to "specific" first`,
        ),
      );
    }
  }
}
