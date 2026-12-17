import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { from, switchMap, type Observable } from 'rxjs';
import { UserProfileService } from './user-profile.service.js';

/**
 * Runs after authentication, before the handler: the caller's profile exists
 * by the time the handler stamps `created_by` / `updated_by` with their id.
 */
@Injectable()
export class UserProfileInterceptor implements NestInterceptor {
  constructor(
    private readonly auth: AuthenticationContext,
    private readonly profiles: UserProfileService,
  ) {}

  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const user = this.auth.user;
    if (!user) return next.handle();
    return from(this.profiles.touch(user)).pipe(switchMap(() => next.handle()));
  }
}
