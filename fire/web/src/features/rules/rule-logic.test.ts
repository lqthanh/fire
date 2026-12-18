import { aRule } from '../../test/fixtures';
import { changedFields, toRuleValues } from './rule-diff';
import {
  icmpTypeError,
  portError,
  toFormValues,
  toRuleBody,
  validateRule,
} from './rule-form';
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

  it.each([
    ['80', true, null],
    ['5000 - 5010', true, null],
    ['rpc', true, null],
    ['rpc', false, 'Invalid port "rpc": expected 1-65535 or a range a-b'],
    ['0', true, 'Invalid port "0": expected 1-65535 or a range a-b'],
    ['65536', true, 'Invalid port "65536": expected 1-65535 or a range a-b'],
    ['10-5', true, 'Invalid port "10-5": expected 1-65535 or a range a-b'],
    ['http', true, 'Invalid port "http": expected 1-65535 or a range a-b'],
  ])('checks port %j (keywords %s) like the API', (port, keywords, error) => {
    expect(portError([port], keywords)).toBe(error);
  });

  it.each([
    ['8', null],
    ['3:4', null],
    ['256', 'Invalid ICMP type "256": values must be 0-255'],
    ['3:', 'Invalid ICMP type "3:": expected "type" or "type:code"'],
    ['echo', 'Invalid ICMP type "echo": expected "type" or "type:code"'],
  ])('checks ICMP type %j like the API', (type, error) => {
    expect(icmpTypeError([type])).toBe(error);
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
