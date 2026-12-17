import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RuleAddress } from './rule-address.entity.js';
import { RuleAddressRepository } from './rule-address.repository.js';
import { RuleAddressesController } from './rule-addresses.controller.js';
import { RuleAddressesService } from './rule-addresses.service.js';
import { Rule } from './rule.entity.js';
import { RuleRepository } from './rule.repository.js';
import { RulesController } from './rules.controller.js';
import { RulesService } from './rules.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Rule, RuleAddress])],
  controllers: [RulesController, RuleAddressesController],
  providers: [
    RuleRepository,
    RulesService,
    RuleAddressRepository,
    RuleAddressesService,
  ],
})
export class RulesModule {}
