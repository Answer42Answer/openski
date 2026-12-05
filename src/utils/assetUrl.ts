/// <reference types="vite/client" />
/**
 * Resolves static assets under public/ cleanly across both local dev ('/')
 * and GitHub Pages subpaths (e.g. '/china-ski-sim/').
 */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.replace(/^\/+/, '');
  return `${cleanBase}${cleanPath}`;
}
