import { Injectable } from '@nestjs/common';
import { RequestValidationException } from '../common/http/request-validation.exception.js';
import { ILike, type FindOptionsWhere } from 'typeorm';
import {
  BaseCrudService,
  toAuditResponse,
} from '../common/crud/base-crud.service.js';
import type { Rule } from './rule.entity.js';
import { RuleRepository } from './rule.repository.js';
import {
  ruleProblems,
  type CreateRule,
  type RuleListQuery,
  type RuleResponse,
  type UpdateRule,
} from './rule.schemas.js';

/** `%` and `_` are wildcards in LIKE: match them literally. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

@Injectable()
export class RulesService extends BaseCrudService<
  Rule,
  CreateRule,
  UpdateRule,
  RuleResponse,
  RuleListQuery
> {
  protected readonly resourceName = 'Rule';

  constructor(repository: RuleRepository) {
    super(repository);
  }

  /** Cross-field rules apply to the row as it will be, not to the PATCH body alone. */
  override async update(
    id: string,
    input: UpdateRule,
    expectedVersion?: number,
  ): Promise<RuleResponse> {
    const current = await this.repository.findById(id);
    if (!current) throw this.notFound();

    const problems = ruleProblems({
      direction: input.direction ?? current.direction,
      protocol: input.protocol ?? current.protocol,
      localPorts: input.localPorts ?? current.localPorts,
      remotePorts: input.remotePorts ?? current.remotePorts,
      icmpTypes: input.icmpTypes ?? current.icmpTypes,
      edgeTraversal: input.edgeTraversal ?? current.edgeTraversal,
    });
    if (problems.length > 0) {
      throw new RequestValidationException(problems);
    }
    // Guard on the version that was checked, so a concurrent change can't slip in between.
    return super.update(id, input, expectedVersion ?? current.version);
  }

  protected toResponse(rule: Rule): RuleResponse {
    return {
      id: rule.id,
      displayName: rule.displayName,
      description: rule.description,
      enabled: rule.enabled,
      direction: rule.direction,
      action: rule.action,
      program: rule.program,
      service: rule.service,
      protocol: rule.protocol,
      localPorts: rule.localPorts,
      remotePorts: rule.remotePorts,
      icmpTypes: rule.icmpTypes,
      localAddressMode: rule.localAddressMode,
      remoteAddressMode: rule.remoteAddressMode,
      profiles: rule.profiles,
      interfaceTypes: rule.interfaceTypes,
      edgeTraversal: rule.edgeTraversal,
      ...toAuditResponse(rule),
    };
  }

  protected buildWhere(query: RuleListQuery): FindOptionsWhere<Rule> {
    return {
      ...(query.search && {
        displayName: ILike(`%${escapeLike(query.search)}%`),
      }),
      ...(query.direction && { direction: query.direction }),
      ...(query.action && { action: query.action }),
      ...(query.enabled !== undefined && { enabled: query.enabled }),
    };
  }
}
