import type { SkiEngine } from '../engine/SkiEngine';

/**
 * Exposes the live SkiEngine on `window.__openski` so QA automation (browser console, screenshot scripts,
 * CI visual diffs) can drive deterministic photo-mode captures without touching game code.
 * Purely additive: no gameplay behaviour depends on it.
 */
export function installDebugBridge(engine: SkiEngine): void {
  const allow =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1');
  if (!allow) return;
  (window as unknown as { __openski?: SkiEngine }).__openski = engine;
}
