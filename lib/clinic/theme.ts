/**
 * Builds CSS variable overrides from the clinic's brand colours.
 * Shades are mixed from the two base colours so every existing
 * var(--color-forest-*) / var(--color-gold-*) usage follows the brand.
 */
const HEX = /^#[0-9A-Fa-f]{6}$/;

export function brandCss(primary?: string | null, accent?: string | null): string {
  const p = primary && HEX.test(primary) ? primary : null;
  const a = accent && HEX.test(accent) ? accent : null;
  if (!p && !a) return "";
  const vars: string[] = [];
  if (p) {
    vars.push(
      `--color-forest-700:${p}`,
      `--color-forest-900:color-mix(in srgb, ${p} 60%, black)`,
      `--color-forest-600:color-mix(in srgb, ${p} 85%, white)`,
      `--color-forest-500:color-mix(in srgb, ${p} 75%, white)`,
      `--color-forest-200:color-mix(in srgb, ${p} 30%, white)`,
      `--color-forest-100:color-mix(in srgb, ${p} 16%, white)`,
      `--color-forest-50:color-mix(in srgb, ${p} 6%, white)`,
    );
  }
  if (a) {
    vars.push(
      `--color-gold-500:${a}`,
      `--color-gold-600:color-mix(in srgb, ${a} 82%, black)`,
      `--color-gold-400:color-mix(in srgb, ${a} 80%, white)`,
    );
  }
  return `:root{${vars.join(";")}}`;
}
