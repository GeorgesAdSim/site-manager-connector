// Marker pour que TS considère ce fichier comme un module (pas de top-level export réel).
export {};

/**
 * Overlay standalone — Niveau 1 d'intégration Site Manager.
 *
 * Injectable sur n'importe quel site via :
 *   <script src="https://unpkg.com/@adsim/site-manager-connector/dist/overlay/index.js"
 *           data-supabase-url="https://xxx.supabase.co"
 *           data-supabase-key="eyJ..."
 *           data-site-id="mon-site"></script>
 *
 * Ce script :
 *   1. Lit la config depuis les data-* attributes du <script>
 *   2. Crée un client Supabase minimaliste via fetch (pas de dépendance @supabase/supabase-js)
 *   3. Cherche une entrée dans sm_seo_meta pour l'URL courante (page_type='url', page_id=pathname)
 *   4. Si trouvée, met à jour <title>, meta description, canonical, og:*
 *   5. Cherche les JSON-LD dans sm_schema_org et les injecte
 *   6. Expose window.SiteManagerOverlay pour debug
 *
 * Aucune dépendance React, aucun framework, aucun build côté site. Pur fetch + DOM.
 */

interface OverlayConfig {
  supabaseUrl: string;
  supabaseKey: string;
  siteId: string;
  locale: string;
  pageType: string;
  pageId: string;
  debug: boolean;
}

interface SeoRow {
  meta_title: string | null;
  meta_description: string | null;
  canonical: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  noindex: boolean;
}

interface SchemaRow {
  data: Record<string, unknown>;
}

// ─── Bootstrap ─────────────────────────────────────────────────────

(function bootstrap() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const config = readConfig();
  if (!config) return;

  if (config.debug) console.log('[SM Overlay] config', config);

  // Expose un handle minimal pour debug
  (window as unknown as { SiteManagerOverlay: unknown }).SiteManagerOverlay = {
    config,
    refresh: () => applyAll(config),
  };

  // Appliquer dès que le DOM est prêt
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => applyAll(config));
  } else {
    applyAll(config);
  }
})();

// ─── Config depuis les data-* du <script> ─────────────────────────

function readConfig(): OverlayConfig | null {
  const script = document.currentScript as HTMLScriptElement | null
    ?? document.querySelector<HTMLScriptElement>('script[data-supabase-url][data-supabase-key]');

  if (!script) {
    console.warn('[SM Overlay] Pas de <script> trouvé avec data-supabase-url. Abandon.');
    return null;
  }

  const supabaseUrl = script.getAttribute('data-supabase-url');
  const supabaseKey = script.getAttribute('data-supabase-key');
  const siteId = script.getAttribute('data-site-id') ?? 'default';

  if (!supabaseUrl || !supabaseKey) {
    console.warn('[SM Overlay] data-supabase-url et data-supabase-key requis.');
    return null;
  }

  return {
    supabaseUrl: supabaseUrl.replace(/\/$/, ''),
    supabaseKey,
    siteId,
    locale: script.getAttribute('data-locale') ?? document.documentElement.lang ?? 'fr',
    pageType: script.getAttribute('data-page-type') ?? 'url',
    pageId: script.getAttribute('data-page-id') ?? window.location.pathname,
    debug: script.hasAttribute('data-debug'),
  };
}

// ─── Application des meta + schemas ────────────────────────────────

async function applyAll(config: OverlayConfig): Promise<void> {
  try {
    const [seo, schemas] = await Promise.all([
      fetchSeo(config),
      fetchSchemas(config),
    ]);
    if (seo) applySeo(seo);
    if (schemas.length > 0) applySchemas(schemas);
    if (config.debug) console.log('[SM Overlay] applied', { seo, schemas: schemas.length });
  } catch (err) {
    if (config.debug) console.warn('[SM Overlay] erreur', err);
  }
}

async function fetchSeo(config: OverlayConfig): Promise<SeoRow | null> {
  const url = new URL(`${config.supabaseUrl}/rest/v1/sm_seo_meta`);
  url.searchParams.set('select', 'meta_title,meta_description,canonical,og_title,og_description,og_image,noindex');
  url.searchParams.set('page_type', `eq.${config.pageType}`);
  url.searchParams.set('page_id', `eq.${config.pageId}`);
  url.searchParams.set('locale', `eq.${config.locale}`);
  url.searchParams.set('limit', '1');

  const res = await fetch(url.toString(), {
    headers: {
      apikey: config.supabaseKey,
      Authorization: `Bearer ${config.supabaseKey}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as SeoRow[];
  return rows[0] ?? null;
}

async function fetchSchemas(config: OverlayConfig): Promise<SchemaRow[]> {
  const url = new URL(`${config.supabaseUrl}/rest/v1/sm_schema_org`);
  url.searchParams.set('select', 'data');
  url.searchParams.set('page_type', `eq.${config.pageType}`);
  url.searchParams.set('page_id', `eq.${config.pageId}`);

  const res = await fetch(url.toString(), {
    headers: {
      apikey: config.supabaseKey,
      Authorization: `Bearer ${config.supabaseKey}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) return [];
  return (await res.json()) as SchemaRow[];
}

function applySeo(seo: SeoRow): void {
  if (seo.meta_title) document.title = seo.meta_title;
  setMeta('description', seo.meta_description);
  setMeta('robots', seo.noindex ? 'noindex, nofollow' : null);

  setMetaProperty('og:title', seo.og_title ?? seo.meta_title);
  setMetaProperty('og:description', seo.og_description ?? seo.meta_description);
  setMetaProperty('og:image', seo.og_image);

  if (seo.canonical) {
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = seo.canonical;
  }
}

function applySchemas(schemas: SchemaRow[]): void {
  // Nettoyer les injections précédentes de l'overlay
  document.querySelectorAll('script[data-sm-overlay-schema]').forEach((el) => el.remove());

  for (const { data } of schemas) {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-sm-overlay-schema', 'true');
    script.textContent = JSON.stringify(data);
    document.head.appendChild(script);
  }
}

function setMeta(name: string, content: string | null | undefined): void {
  if (!content) return;
  let tag = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = name;
    document.head.appendChild(tag);
  }
  tag.content = content;
}

function setMetaProperty(property: string, content: string | null | undefined): void {
  if (!content) return;
  let tag = document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('property', property);
    document.head.appendChild(tag);
  }
  tag.content = content;
}
