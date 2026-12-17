import { Injectable } from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { BaseRepository } from '../common/database/base.repository.js';
import { Rule } from './rule.entity.js';

@Injectable()
export class RuleRepository extends BaseRepository<Rule> {
  constructor(
    @InjectRepository(Rule) repository: Repository<Rule>,
    auth: AuthenticationContext,
  ) {
    super(repository, auth);
  }
}
