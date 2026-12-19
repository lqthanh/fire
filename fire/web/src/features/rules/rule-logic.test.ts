import { aRule } from '../../test/fixtures';
import { changedFields, toRuleValues } from './rule-diff';
import { portError, toFormValues, toRuleBody, validateRule } from './rule-form';
import { NEW_RULE } from './rule-options';

describe('rule form logic', () => {
  it('turns empty text into null and trims the name', () => {
    const body = toRuleBody({
      ...toFormValues(NEW_RULE),
      displayName: '  Web  ',
      description: '   ',
    });
    expect(body).toMatchObject({ displayName: 'Web', description: null });
    // Rules apply to all programs and services: nothing to send.
    expect(body).not.toHaveProperty('program');
    expect(body).not.toHaveProperty('service');
  });

  it('checks the cross-field rules Windows enforces', () => {
    const errors = validateRule({
      ...toFormValues(NEW_RULE),
      displayName: '',
      direction: 'outbound',
      localPorts: ['80'],
      edgeTraversal: 'allow',
    });
    expect(errors).toEqual({
      displayName: 'Name is required',
      description: null,
      localPorts: null,
      remotePorts: null,
      edgeTraversal: 'Edge traversal applies to inbound rules only',
    });
  });

  it.each([
    ['80', null],
    ['5000 - 5010', null],
    ['RPC', 'Invalid port "RPC": expected 1-65535 or a range a-b'],
    ['0', 'Invalid port "0": expected 1-65535 or a range a-b'],
    ['65536', 'Invalid port "65536": expected 1-65535 or a range a-b'],
    ['10-5', 'Invalid port "10-5": expected 1-65535 or a range a-b'],
    ['http', 'Invalid port "http": expected 1-65535 or a range a-b'],
  ])('checks port %j like the API', (port, error) => {
    expect(portError([port])).toBe(error);
  });

  it.each([
    ["Web 'x'"],
    ['Web $(calc)'],
    ['Web; calc'],
    ['Web\nnext'],
    ['Web\u200b'],
    ['Web\u202eexe'],
  ])('refuses the name %j, as the API does', (displayName) => {
    expect(
      validateRule({ ...toFormValues(NEW_RULE), displayName }).displayName,
    ).toMatch(/^Use only letters, digits/);
  });

  it('accepts names in any script and refuses control characters in a description', () => {
    const errors = validateRule({
      ...toFormValues(NEW_RULE),
      displayName: 'Máy chủ game (EU-1) #2',
      description: 'Line one\nLine two\u001b[2J',
    });
    expect(errors.displayName).toBeNull();
    expect(errors.description).toMatch(/no control or invisible characters/);
  });

  it('accepts a valid rule', () => {
    const errors = validateRule({
      ...toFormValues(NEW_RULE),
      displayName: 'Web',
      protocol: 'tcp',
      localPorts: ['443'],
    });
    expect(Object.values(errors).every((e) => e === null)).toBe(true);
  });

  it('sends only the changed fields in a PATCH', () => {
    const rule = aRule();
    expect(changedFields(rule, toRuleValues(rule))).toEqual({});
    expect(
      changedFields(rule, {
        ...toRuleValues(rule),
        displayName: 'New',
        localPorts: ['443', '80'],
      }),
    ).toEqual({ displayName: 'New', localPorts: ['443', '80'] });
  });
});
