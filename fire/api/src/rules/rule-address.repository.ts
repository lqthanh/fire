import { Injectable } from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { BaseRepository } from '../common/database/base.repository.js';
import { RuleAddress } from './rule-address.entity.js';

@Injectable()
export class RuleAddressRepository extends BaseRepository<RuleAddress> {
  constructor(
    @InjectRepository(RuleAddress) repository: Repository<RuleAddress>,
    auth: AuthenticationContext,
  ) {
    super(repository, auth);
  }
}
