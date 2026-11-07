/**
 * Lightweight Deno-style unit checks mirrored for Jest by exporting helpers
 * through a duplicated pure module under src for CI without Deno.
 */
export function sanitizeLockScreen(text: string): string {
  return text
    .replace(/\b-?\d{1,3}\.\d{3,}\b/g, '[loc]')
    .replace(/\b\d{1,3}\.\d{4,},\s*-?\d{1,3}\.\d{4,}\b/g, '[location]')
    .slice(0, 120);
}
