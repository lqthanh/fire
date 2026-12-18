import { aRule } from '../../test/fixtures';
import { changedFields, toRuleValues } from './rule-diff';
import { toFormValues, toRuleBody, validateRule } from './rule-form';
import { NEW_RULE } from './rule-options';

describe('rule form logic', () => {
  it('turns empty text into null and trims the name', () => {
    const body = toRuleBody({
      ...toFormValues(NEW_RULE),
      displayName: '  Web  ',
      description: '   ',
      program: 'C:\\app.exe',
    });
    expect(body).toMatchObject({
      displayName: 'Web',
      description: null,
      program: 'C:\\app.exe',
    });
  });

  it('checks the cross-field rules Windows enforces', () => {
    const errors = validateRule({
      ...toFormValues(NEW_RULE),
      displayName: '',
      direction: 'outbound',
      protocol: 'any',
      localPorts: ['80'],
      icmpTypes: ['8'],
      edgeTraversal: 'allow',
    });
    expect(errors).toEqual({
      displayName: 'Name is required',
      localPorts: 'Ports require protocol TCP or UDP',
      remotePorts: null,
      icmpTypes: 'ICMP types require protocol ICMPv4 or ICMPv6',
      edgeTraversal: 'Edge traversal applies to inbound rules only',
    });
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
