import { BadRequestException } from '@nestjs/common';

const MAX_VERSION = 2_147_483_647;

/** Strong ETag of a resource version: `"3"`. */
export function toEtag(version: number): string {
  return `"${version}"`;
}

/**
 * Reads the version a client expects from `If-Match`.
 * Absent or `*`: no version check (undefined). Several tags are not supported.
 */
export function parseIfMatch(header: string | undefined): number | undefined {
  const value = header?.trim();
  if (!value || value === '*') return undefined;
  // Versions are int columns: at most 10 digits, and within int range.
  const match = /^(?:W\/)?"(\d{1,10})"$/.exec(value);
  const version = Number(match?.[1]);
  if (!match || version > MAX_VERSION)
    throw new BadRequestException('If-Match must be a single ETag, e.g. "3"');
  return version;
}
