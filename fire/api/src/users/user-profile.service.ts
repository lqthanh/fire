import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth-user.js';
import { UserProfile } from './user-profile.entity.js';

/** How often `last_seen_on` is refreshed when nothing else changed. */
const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

@Injectable()
export class UserProfileService {
  /** Last profile written per user, so most requests write nothing. */
  private readonly synced = new Map<
    string,
    { fingerprint: string; at: number }
  >();

  constructor(
    @InjectRepository(UserProfile)
    private readonly profiles: Repository<UserProfile>,
  ) {}

  /** Upserts the caller's profile from the token, at most once per interval unless it changed. */
  async touch(user: AuthUser, now = Date.now()): Promise<void> {
    const fingerprint = JSON.stringify([user.username, user.name, user.email]);
    const last = this.synced.get(user.id);
    if (
      last &&
      last.fingerprint === fingerprint &&
      now - last.at < REFRESH_INTERVAL_MS
    )
      return;

    await this.profiles.upsert(
      {
        id: user.id,
        username: user.username,
        displayName: user.name,
        email: user.email,
        lastSeenOn: new Date(now),
      },
      ['id'],
    );
    this.synced.set(user.id, { fingerprint, at: now });
  }
}
