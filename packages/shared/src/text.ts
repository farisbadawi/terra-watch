/**
 * House style for text shown in the app: no em or en dashes. Upstream text
 * (place names, agency summaries) goes through this before it reaches the UI.
 */
export function tidyDashes(text: string): string {
  return text
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, '$1 to $2')
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/,\s*,/g, ',');
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '\u2013',
  mdash: '\u2014',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  deg: '°',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X'))
      return String.fromCodePoint(parseInt(code.slice(2), 16));
    if (code.startsWith('#')) return String.fromCodePoint(parseInt(code.slice(1), 10));
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Strips markup to plain text. Output is only ever rendered as text, never as HTML. */
export function htmlToText(html: string): string {
  return tidyDashes(
    decodeEntities(html.replace(/<[^>]*>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

/** Pulls `<li>` items out of an HTML fragment as plain text. */
export function htmlListItems(html: string): string[] {
  const items: string[] = [];
  for (const match of html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
    const text = htmlToText(match[1] ?? '');
    if (text) items.push(text);
  }
  return items;
}

export const capitalize = (text: string): string =>
  text.length ? text.charAt(0).toUpperCase() + text.slice(1) : text;

/**
 * Bulletins from the NWS are hard wrapped at about 70 characters. Joins the
 * lines of each paragraph back together, keeping blank lines between
 * paragraphs and line breaks before list markers.
 */
export function reflow(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((p) => p.trim().replace(/[ \t]*\n[ \t]*(?![*-] )/g, ' '))
    .filter(Boolean)
    .join('\n\n');
}
