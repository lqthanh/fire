import {
  addressKind,
  InvalidAddressError,
  parseFirewallAddress,
} from './firewall-address';

// Same cases as fire-api's src/rules/firewall-address.spec.ts.
describe('parseFirewallAddress (browser copy)', () => {
  it.each([
    ['203.0.113.10', 'ip', '203.0.113.10'],
    [' 203.0.113.10 ', 'ip', '203.0.113.10'],
    ['10.0.0.1/32', 'ip', '10.0.0.1'],
    ['198.51.100.7/24', 'subnet', '198.51.100.0/24'],
    ['10.0.0.0/255.255.0.0', 'subnet', '10.0.0.0/16'],
    ['0.0.0.0/0', 'subnet', '0.0.0.0/0'],
    ['10.0.0.1-10.0.0.50', 'range', '10.0.0.1-10.0.0.50'],
    ['10.0.0.9 - 10.0.0.9', 'ip', '10.0.0.9'],
    ['2001:DB8:0:0:0:0:0:1', 'ip', '2001:db8::1'],
    ['2001:db8::/32', 'subnet', '2001:db8::/32'],
    ['2001:db8::1/64', 'subnet', '2001:db8::/64'],
    ['::1', 'ip', '::1'],
    ['fe80::1-fe80::ff', 'range', 'fe80::1-fe80::ff'],
    ['localsubnet', 'keyword', 'LocalSubnet'],
    ['DefaultGateway', 'keyword', 'DefaultGateway'],
  ])('%s -> %s %s', (input, kind, value) => {
    expect(parseFirewallAddress(input)).toEqual({ kind, value });
  });

  it.each([
    'any',
    '',
    '256.0.0.1',
    '01.0.0.1',
    '10.0.0',
    '10.0.0.1/33',
    '10.0.0.0/255.0.255.0',
    '10.0.0.50-10.0.0.1',
    '10.0.0.1-::1',
    '10.0.0.1-10.0.0.2-10.0.0.3',
    'fe80::1%eth0',
    '::ffff:1.2.3.4',
    'example.com',
  ])('rejects %j', (input) => {
    expect(() => parseFirewallAddress(input)).toThrow(InvalidAddressError);
  });

  it('classifies stored values', () => {
    expect(addressKind('10.0.0.1')).toBe('ip');
    expect(addressKind('10.0.0.0/8')).toBe('subnet');
    expect(addressKind('10.0.0.1-10.0.0.9')).toBe('range');
    expect(addressKind('Internet')).toBe('keyword');
  });
});
