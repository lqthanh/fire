import type { Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth-user.js';
import type { UserProfile } from './user-profile.entity.js';
import { UserProfileService } from './user-profile.service.js';

describe('UserProfileService', () => {
  const upsert = vi.fn().mockResolvedValue(undefined);
  const service = new UserProfileService({
    upsert,
  } as unknown as Repository<UserProfile>);
  const user: AuthUser = {
    id: 'u1',
    username: 'ada',
    email: 'ada@example.com',
    name: 'Ada',
    roles: [],
  };
  const minute = 60_000;

  it('writes the first time, then only when the profile changes or the interval passes', async () => {
    await service.touch(user, 0);
    await service.touch(user, 1 * minute);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(
      {
        id: 'u1',
        username: 'ada',
        displayName: 'Ada',
        email: 'ada@example.com',
        lastSeenOn: new Date(0),
      },
      ['id'],
    );

    await service.touch({ ...user, name: 'Ada L.' }, 2 * minute);
    expect(upsert).toHaveBeenCalledTimes(2);

    await service.touch({ ...user, name: 'Ada L.' }, 8 * minute);
    expect(upsert).toHaveBeenCalledTimes(3);
  });
});
