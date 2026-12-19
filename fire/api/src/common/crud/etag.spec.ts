import { BadRequestException } from '@nestjs/common';
import { parseIfMatch, toEtag } from './etag.js';

describe('ETag helpers', () => {
  it('round-trips a version', () => {
    expect(parseIfMatch(toEtag(7))).toBe(7);
    expect(parseIfMatch('W/"7"')).toBe(7);
  });

  it('skips the check when If-Match is absent or *', () => {
    expect(parseIfMatch(undefined)).toBeUndefined();
    expect(parseIfMatch('*')).toBeUndefined();
  });

  it('rejects anything else with 400', () => {
    expect(() => parseIfMatch('7')).toThrow(BadRequestException);
    expect(() => parseIfMatch('"1", "2"')).toThrow(BadRequestException);
    // Beyond the int range of the version column.
    expect(() => parseIfMatch('"2147483648"')).toThrow(BadRequestException);
    expect(() => parseIfMatch('"99999999999999999999"')).toThrow(
      BadRequestException,
    );
    expect(parseIfMatch('"2147483647"')).toBe(2_147_483_647);
  });
});
