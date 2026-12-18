import { permissionsOf } from './permissions';
import { anAddress, users } from '../test/fixtures';

describe('permissionsOf', () => {
  const others = anAddress({
    createdBy: { id: 'someone', username: 'x', displayName: 'X' },
  });
  const robs = anAddress({
    createdBy: { id: users.registrar.id, username: 'rob', displayName: 'Rob' },
  });

  it('lets a rule admin do everything', () => {
    const p = permissionsOf(users.admin);
    expect([
      p.canManageRules,
      p.canRegisterAddresses,
      p.canChangeAddress(others),
    ]).toEqual([true, true, true]);
  });

  it('lets a registrar change only their own addresses', () => {
    const p = permissionsOf(users.registrar);
    expect(p.canManageRules).toBe(false);
    expect(p.canRegisterAddresses).toBe(true);
    expect(p.canChangeAddress(robs)).toBe(true);
    expect(p.canChangeAddress(others)).toBe(false);
  });

  it('gives a viewer read access only', () => {
    const p = permissionsOf(users.viewer);
    expect([
      p.canManageRules,
      p.canRegisterAddresses,
      p.canChangeAddress(robs),
    ]).toEqual([false, false, false]);
  });

  it('grants nothing before the user is known', () => {
    expect(permissionsOf(undefined).canRegisterAddresses).toBe(false);
  });
});
