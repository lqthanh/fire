import { z } from 'zod';

/**
 * Characters allowed in names (rule display names) and in searches on them:
 * letters (any script, with their accents), digits, spaces and
 * `- _ . , : ( ) [ ] / + # @`.
 *
 * Left out on purpose: quotes, backticks, `$ ; | & < > { } \ % ! * = ~ ^ ?`
 * (they mean something to PowerShell or a shell, even if the command runner
 * passes values as data), control characters (line breaks, NUL, escape) and
 * invisible format characters (zero-width spaces, right-to-left overrides)
 * that make two names look the same.
 */
export const NAME_PATTERN = /^[\p{L}\p{M}\p{N} _.,:()[\]/+#@-]+$/u;
export const NAME_HINT =
  'letters, digits, spaces and - _ . , : ( ) [ ] / + # @';

/**
 * Free text (descriptions): any visible character, spaces, line breaks and
 * tabs. No other control characters, no invisible format characters.
 */
export const TEXT_PATTERN = /^[\p{L}\p{M}\p{N}\p{P}\p{S}\p{Zs}\r\n\t]*$/u;
export const TEXT_HINT =
  'visible characters, spaces, line breaks and tabs only (no control or invisible characters)';

/** NFC, so "é" typed as one or two code points is the same name. */
const normalize = (value: string) => value.normalize('NFC');

/**
 * A required name: trimmed, 1..max characters of `NAME_PATTERN`, stored in
 * NFC. Also used for `?search=` on names, so nothing odd reaches SQL.
 */
export function nameSchema(max: number) {
  return z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(NAME_PATTERN, `Use only ${NAME_HINT}`)
    .transform(normalize);
}

/** Optional free text: trimmed, CRLF -> LF, NFC, "" -> null. */
export function optionalTextSchema(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .regex(TEXT_PATTERN, `Use ${TEXT_HINT}`)
    .nullable()
    .transform((value) =>
      value ? normalize(value.replace(/\r\n?/g, '\n')) : null,
    );
}
