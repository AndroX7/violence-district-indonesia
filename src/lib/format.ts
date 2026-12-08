/**
 * Turns the plain .txt content from ./assets into safe, styled HTML strings.
 * Everything is escaped first, so the output is safe for dangerouslySetInnerHTML.
 */

export const esc = (s: unknown = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const TOKEN = '\u0000';

/**
 * Inline formatting for one line of text:
 *  - "5/6/7%" tier values → three spans; CSS shows the one matching [data-tier]
 *  - numbers with units ("60 second", "15%", "50 studs") → highlighted
 */
export function inline(text: string): string {
  const saved: string[] = [];
  const keep = (html: string) => `${TOKEN}${saved.push(html) - 1}${TOKEN}`;
  let out = esc(text);

  out = out.replace(
    /(\d+(?:[.,]\d+)?)(%?)\s*\/\s*(\d+(?:[.,]\d+)?)(%?)\s*\/\s*(\d+(?:[.,]\d+)?)(%?)/g,
    (_, a: string, pa: string, b: string, pb: string, c: string, pc: string) => {
      const unit = pc || pb || pa;
      return keep(
        `<span class="tv" title="Tier I / II / III: ${a}${unit} / ${b}${unit} / ${c}${unit}">` +
          `<b data-t="1">${a}${unit}</b><b data-t="2">${b}${unit}</b><b data-t="3">${c}${unit}</b></span>`,
      );
    },
  );

  out = out.replace(
    /\b(\d+(?:[.,]\d+)?)(\s?(?:%|x\b|seconds?\b|secs?\b|s\b|studs?(?:\s?\/\s?s(?:ec)?)?\b|minutes?\b|tokens?\b|charges?\b|uses?\b))/gi,
    (m) => keep(`<em class="num">${m}</em>`),
  );

  // Emphasise ALL-CAPS warnings ("THAT CAN BE DODGED BY CROUCHING").
  out = out.replace(/\b([A-Z]{3,}(?:\s+[A-Z]{2,}){2,})\b/g, (m) => keep(`<strong>${m.toLowerCase()}</strong>`));

  return out.replace(new RegExp(`${TOKEN}(\\d+)${TOKEN}`, 'g'), (_, i: string) => saved[+i]);
}

/**
 * Block formatting: paragraphs, bullet lists ("- ", "• ") and short label
 * lines ("Effects", "Special State: Fatigue.") as sub-headings.
 */
export function blocks(text: string): string {
  const lines = String(text || '').split('\n');
  const html: string[] = [];
  let list: string[] | null = null;
  const flush = () => {
    if (list) html.push(`<ul>${list.join('')}</ul>`);
    list = null;
  };
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flush();
      return;
    }
    const bullet = line.match(/^(?:[-•–*])\s*(.+)$/);
    if (bullet) {
      (list ||= []).push(`<li>${inline(bullet[1])}</li>`);
      return;
    }
    flush();
    const next = lines.slice(idx + 1).find((l) => l.trim());
    const words = line.split(/\s+/).length;
    const isLabel =
      next &&
      !/^\d/.test(line) &&
      ((words <= 3 && !/[.,;!?]$/.test(line)) || (/^(?:special [\w ]+|effects?|upon [\w ]+)\s*[:.]?/i.test(line) && words <= 5));
    if (isLabel) html.push(`<h5>${esc(line.replace(/[:.,]$/, ''))}</h5>`);
    else if (/:$/.test(line) && words <= 6) html.push(`<h5>${esc(line.replace(/:$/, ''))}</h5>`);
    else html.push(`<p>${inline(line)}</p>`);
  });
  flush();
  return html.join('');
}

/** Find a cooldown in free text: "60 second cooldown", "cooldown of 40 seconds", "Cooldown: 30 seconds". */
export function findCooldown(text: string): string | null {
  const m =
    text.match(/(\d+)\s*(?:-|\s)?seconds?\s+cooldown/i) ||
    text.match(/cooldown\s+(?:of|for)?\s*(?:now\s+)?(?:after[^.]*?)?(\d+)\s*seconds?/i) ||
    text.match(/(\d+)\s*s(?:ec)?\s+cooldown/i);
  return m ? `${m[1]}s` : null;
}

/** Count tips across all sections. */
export const tipCount = (sections: { items: string[] }[]) => sections.reduce((n, s) => n + s.items.length, 0);
