/** Escaped Text für die Verwendung im HTML-Body und in Attributen. */
export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Wandelt Absätze (Leerzeile = neuer Absatz) in <p>-Tags. */
export function paragraphs(text: string | undefined): string {
  if (!text) return '';
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

export function attr(name: string, value: string | undefined | null): string {
  return value ? ` ${name}="${esc(value)}"` : '';
}

/** Entfernt Tags, um aus HTML eine grobe Wortzahl zu bestimmen. */
export function stripTags(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
}
