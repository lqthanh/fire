import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CrudController } from '../common/crud/crud-controller.factory.js';
import { uuidIdSchema } from '../common/crud/crud.schemas.js';
import { RULE_ADMIN } from './roles.js';
import {
  createRuleSchema,
  ruleListQuerySchema,
  ruleResponseSchema,
  updateRuleSchema,
} from './rule.schemas.js';
import { RulesService } from './rules.service.js';

/** Every signed-in user can read rules; only rule admins change them. */
@ApiTags('rules')
@Controller('rules')
export class RulesController extends CrudController({
  name: 'rule',
  idSchema: uuidIdSchema,
  createSchema: createRuleSchema,
  updateSchema: updateRuleSchema,
  responseSchema: ruleResponseSchema,
  listQuerySchema: ruleListQuerySchema,
  roles: { create: [RULE_ADMIN], update: [RULE_ADMIN], delete: [RULE_ADMIN] },
}) {
  constructor(service: RulesService) {
    super(service);
  }
}
