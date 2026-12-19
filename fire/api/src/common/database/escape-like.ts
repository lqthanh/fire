/** Escapes `LIKE` wildcards so user text matches literally. */
export const escapeLike = (text: string) =>
  text.replace(/[\\%_]/g, (c) => `\\${c}`);
