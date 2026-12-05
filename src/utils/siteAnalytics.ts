import { useEffect, useState } from 'react';

export interface SiteTrafficStats {
  /** Unique visitors to OpenSki */
  uv: number;
  /** Total experience / page visits to OpenSki */
  pv: number;
  /** True when showing local dev placeholder so localhost reloads never inflate production stats */
  isLocalDev?: boolean;
}

const CANONICAL_PROD_URL = 'https://answer42answer.github.io/openski/';
const VERCOUNT_ENDPOINT = 'https://events.vercount.one/api/v2/log';
const UV_STORAGE_KEY = 'openski_uv_marked_v1';
const SESSION_CACHE_KEY = 'openski_traffic_session_v1';
const LAST_KNOWN_CACHE_KEY = 'openski_traffic_last_v1';

let cachedStats: SiteTrafficStats | null = null;
let inflightPromise: Promise<SiteTrafficStats | null> | null = null;
let externalScriptsBootstrapped = false;

function isProductionSiteHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  if (!h || h === 'localhost' || h === '127.0.0.1' || h.startsWith('192.168.') || h.startsWith('10.')) {
    return false;
  }
  return true;
}

function readCachedTraffic(storage: Storage | undefined, key: string): SiteTrafficStats | null {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SiteTrafficStats>;
    if (typeof parsed.pv === 'number' && typeof parsed.uv === 'number') {
      return { uv: parsed.uv, pv: parsed.pv, isLocalDev: parsed.isLocalDev };
    }
  } catch {
    // Ignore private-browsing storage errors
  }
  return null;
}

function saveCachedTraffic(stats: SiteTrafficStats): void {
  try {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(stats));
    localStorage.setItem(LAST_KNOWN_CACHE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Optional zero-backend external analytics loader (activates automatically if env IDs are configured):
 * - Umami Cloud / self-hosted (`VITE_UMAMI_WEBSITE_ID`, optional `VITE_UMAMI_SRC`)
 * - Microsoft Clarity session heatmaps & funnels (`VITE_CLARITY_ID`)
 * - Cloudflare Web Analytics (`VITE_CF_BEACON_TOKEN`)
 */
export function bootstrapExternalAnalytics(): void {
  if (externalScriptsBootstrapped || typeof document === 'undefined' || !isProductionSiteHost()) return;
  externalScriptsBootstrapped = true;

  const env = import.meta.env as Record<string, string | undefined>;

  if (env.VITE_UMAMI_WEBSITE_ID) {
    const s = document.createElement('script');
    s.defer = true;
    s.src = env.VITE_UMAMI_SRC || 'https://cloud.umami.is/script.js';
    s.setAttribute('data-website-id', env.VITE_UMAMI_WEBSITE_ID);
    document.head.appendChild(s);
  }

  if (env.VITE_CF_BEACON_TOKEN) {
    const s = document.createElement('script');
    s.defer = true;
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: env.VITE_CF_BEACON_TOKEN }));
    document.head.appendChild(s);
  }

  if (env.VITE_CLARITY_ID) {
    const clarityId = env.VITE_CLARITY_ID;
    const win = window as unknown as Record<string, unknown>;
    if (!win.clarity) {
      win.clarity = function (...args: unknown[]) {
        const fn = win.clarity as { q?: unknown[][] };
        (fn.q = fn.q || []).push(args);
      };
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`;
      document.head.appendChild(s);
    }
  }
}

/**
 * Emits structured ski telemetry events (resort selection, ski run start, outfit change)
 * to any connected external analytics dashboard (Umami / GA4 / Clarity) without blocking FPS.
 */
export function trackSkiEvent(eventName: string, props?: Record<string, string | number | boolean>): void {
  if (typeof window === 'undefined' || !isProductionSiteHost()) return;
  try {
    const win = window as unknown as {
      umami?: { track?: (name: string, data?: Record<string, unknown>) => void };
      gtag?: (cmd: string, name: string, data?: Record<string, unknown>) => void;
      clarity?: (cmd: string, name: string) => void;
    };
    win.umami?.track?.(eventName, props);
    win.gtag?.('event', eventName, props);
    win.clarity?.('event', eventName);
  } catch {
    // Analytics must never interrupt gameplay
  }
}

/**
 * Records at most ONE visit per browser tab session against the canonical GitHub Pages URL
 * and returns live `{ uv, pv }` totals. Non-blocking with 4.5s timeout & local fallback.
 */
export async function fetchSiteTraffic(): Promise<SiteTrafficStats | null> {
  if (cachedStats) return cachedStats;

  if (!isProductionSiteHost()) {
    cachedStats = { uv: 42, pv: 142, isLocalDev: true };
    return cachedStats;
  }

  const sessionHit = readCachedTraffic(
    typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
    SESSION_CACHE_KEY
  );
  if (sessionHit) {
    cachedStats = sessionHit;
    return sessionHit;
  }

  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    let isNewUv = true;
    try {
      isNewUv = localStorage.getItem(UV_STORAGE_KEY) !== '1';
    } catch {
      isNewUv = false;
    }

    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4500);
    try {
      const res = await fetch(VERCOUNT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: CANONICAL_PROD_URL, isNewUv }),
        signal: ctrl.signal,
      });
      window.clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        status?: string;
        data?: { site_uv?: number; site_pv?: number; page_pv?: number };
      };
      const rawUv = Math.max(1, Number(json?.data?.site_uv ?? 1));
      const rawPv = Math.max(rawUv, Number(json?.data?.page_pv ?? json?.data?.site_pv ?? 1));
      try {
        localStorage.setItem(UV_STORAGE_KEY, '1');
      } catch {
        // Ignore
      }
      const stats: SiteTrafficStats = { uv: rawUv, pv: rawPv };
      cachedStats = stats;
      saveCachedTraffic(stats);
      return stats;
    } catch {
      window.clearTimeout(timer);
      const fallback = readCachedTraffic(
        typeof localStorage !== 'undefined' ? localStorage : undefined,
        LAST_KNOWN_CACHE_KEY
      );
      if (fallback) cachedStats = fallback;
      return fallback;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export function useSiteTraffic(): SiteTrafficStats | null {
  const [stats, setStats] = useState<SiteTrafficStats | null>(() => cachedStats);

  useEffect(() => {
    let cancelled = false;
    // Defer analytics network call slightly after initial paint so 3D terrain loading always gets 100% priority
    const timer = window.setTimeout(() => {
      bootstrapExternalAnalytics();
      fetchSiteTraffic().then((res) => {
        if (!cancelled && res) setStats(res);
      });
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return stats;
}
