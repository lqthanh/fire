import { BadRequestException } from '@nestjs/common';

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
  const match = /^(?:W\/)?"(\d+)"$/.exec(value);
  if (!match)
    throw new BadRequestException('If-Match must be a single ETag, e.g. "3"');
  return Number(match[1]);
}
