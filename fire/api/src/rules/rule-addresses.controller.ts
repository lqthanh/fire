import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CrudController } from '../common/crud/crud-controller.factory.js';
import { uuidIdSchema } from '../common/crud/crud.schemas.js';
import { IP_REGISTER, RULE_ADMIN } from './roles.js';
import {
  createRuleAddressSchema,
  ruleAddressListQuerySchema,
  ruleAddressResponseSchema,
  updateRuleAddressSchema,
} from './rule-address.schemas.js';
import { RuleAddressesService } from './rule-addresses.service.js';

/**
 * Addresses of the rules' Scope tab. Every signed-in user can read them;
 * registrars add addresses and change or remove their own.
 */
@ApiTags('rule-addresses')
@Controller('rule-addresses')
export class RuleAddressesController extends CrudController({
  name: 'rule address',
  idSchema: uuidIdSchema,
  createSchema: createRuleAddressSchema,
  updateSchema: updateRuleAddressSchema,
  responseSchema: ruleAddressResponseSchema,
  listQuerySchema: ruleAddressListQuerySchema,
  roles: {
    create: [RULE_ADMIN, IP_REGISTER],
    update: [RULE_ADMIN, IP_REGISTER],
    delete: [RULE_ADMIN, IP_REGISTER],
  },
}) {
  constructor(service: RuleAddressesService) {
    super(service);
  }
}
