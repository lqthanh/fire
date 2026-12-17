import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserProfile } from './user-profile.entity.js';
import { UserProfileInterceptor } from './user-profile.interceptor.js';
import { UserProfileService } from './user-profile.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserProfile])],
  providers: [
    UserProfileService,
    { provide: APP_INTERCEPTOR, useClass: UserProfileInterceptor },
  ],
})
export class UsersModule {}
