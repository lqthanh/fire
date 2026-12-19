import { zRuleAddressCreate, zRuleCreate } from '../api/generated/zod.gen';

/*
 * Character rules of the API, read from its OpenAPI document (the generated
 * Zod schemas), so the form and the API cannot drift apart. The messages
 * match the API's. Check lengths first: these schemas also check them.
 */

export const NAME_HINT =
  'letters, digits, spaces and - _ . , : ( ) [ ] / + # @';
export const NAME_CHARS_MESSAGE = `Use only ${NAME_HINT}`;
export const TEXT_CHARS_MESSAGE =
  'Use visible characters, spaces, line breaks and tabs only (no control or invisible characters)';
export const ADDRESS_CHARS_MESSAGE =
  'Use only digits, a-f (IPv6), ".", ":", "/" and "-"';

const nameSchema = zRuleCreate.shape.displayName;
const textSchema = zRuleCreate.shape.description.unwrap().unwrap();
const addressSchema = zRuleAddressCreate.shape.address;

/** A name (or a search on names) uses only the allowed characters. */
export function hasNameChars(value: string): boolean {
  return nameSchema.safeParse(value).success;
}

/** Free text has no control or invisible characters. */
export function hasTextChars(value: string): boolean {
  return textSchema.safeParse(value).success;
}

/** An address (or a search on addresses) uses only address characters. */
export function hasAddressChars(value: string): boolean {
  return addressSchema.safeParse(value).success;
}
