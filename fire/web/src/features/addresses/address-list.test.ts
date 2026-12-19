import {
  addressError,
  addressListError,
  LOCAL_KEYWORD_MESSAGE,
  MAX_ADDRESSES,
  parseAddressList,
} from './address-list';

describe('parseAddressList', () => {
  it('splits on lines, commas and semicolons and canonicalizes', () => {
    expect(
      parseAddressList(
        ' 10.0.0.1/32,\n\n198.51.100.7/24 ; dns\n10.0.0.1 - 10.0.0.9',
      ),
    ).toEqual([
      { input: '10.0.0.1/32', ok: true, kind: 'ip', value: '10.0.0.1' },
      {
        input: '198.51.100.7/24',
        ok: true,
        kind: 'subnet',
        value: '198.51.100.0/24',
      },
      { input: 'dns', ok: true, kind: 'keyword', value: 'DNS' },
      {
        input: '10.0.0.1 - 10.0.0.9',
        ok: true,
        kind: 'range',
        value: '10.0.0.1-10.0.0.9',
      },
    ]);
  });

  it('flags invalid entries and duplicates written differently', () => {
    const entries = parseAddressList('10.0.0.1\n300.1.1.1\n10.0.0.1/32');
    expect(entries.map((entry) => entry.ok)).toEqual([true, false, false]);
    expect(entries[2]).toMatchObject({ error: 'Listed twice (10.0.0.1)' });
  });
});

describe('addressListError', () => {
  it('needs at least one valid entry and no invalid ones', () => {
    expect(addressListError(parseAddressList(' , \n'))).toBe(
      'Enter at least one address',
    );
    expect(addressListError(parseAddressList('10.0.0.1, nope, nah'))).toBe(
      'Fix the 2 invalid addresses below',
    );
    expect(addressListError(parseAddressList('10.0.0.1, DNS'))).toBeNull();
  });

  it(`accepts at most ${MAX_ADDRESSES} addresses`, () => {
    const many = Array.from(
      { length: MAX_ADDRESSES + 1 },
      (_, i) => `10.0.${Math.floor(i / 256)}.${i % 256}`,
    ).join('\n');
    expect(addressListError(parseAddressList(many))).toMatch(/At most/);
  });
});

describe('addressError', () => {
  it('explains a single invalid address', () => {
    expect(addressError('')).toBe('Address is required');
    expect(addressError('10.0.0.1')).toBeNull();
    expect(addressError('10.0.0.1/40')).toBe('Invalid prefix or mask "40"');
  });

  it('refuses characters an address cannot have, as the API does', () => {
    for (const input of ['10.0.0.1;calc', "10.0.0.1'", '10.0.0.1$x']) {
      expect(addressError(input)).toBe(
        'Use only digits, letters, ".", ":", "/" and "-"',
      );
    }
  });

  it('allows keywords on the remote side only', () => {
    expect(addressError('DNS')).toBeNull();
    expect(addressError('DNS', 'local')).toBe(LOCAL_KEYWORD_MESSAGE);
    expect(addressError('10.0.0.1', 'local')).toBeNull();
    expect(parseAddressList('10.0.0.1, LocalSubnet', 'local')).toEqual([
      expect.objectContaining({ ok: true, value: '10.0.0.1' }),
      { input: 'LocalSubnet', ok: false, error: LOCAL_KEYWORD_MESSAGE },
    ]);
  });
});
