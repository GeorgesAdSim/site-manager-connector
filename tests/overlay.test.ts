/**
 * Tests pour src/overlay/index.ts
 *
 * L'overlay se bootstrap au chargement du module. On monte un <script> dans
 * le DOM jsdom, on mocke fetch, puis on dynamiquement importe le module.
 * Chaque test utilise vi.resetModules() pour rejouer le bootstrap.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

function clearDom(): void {
  while (document.head.firstChild) document.head.removeChild(document.head.firstChild);
  while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
}

function setupScriptTag(attrs: Record<string, string>): void {
  clearDom();
  const script = document.createElement('script');
  for (const [k, v] of Object.entries(attrs)) script.setAttribute(k, v);
  // Nécessaire pour que le querySelector fallback de readConfig le trouve
  document.head.appendChild(script);
}

describe('overlay standalone', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
    document.title = 'Titre initial';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('ne bootstrap pas si data-supabase-url manquant', async () => {
    clearDom();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await import('../src/overlay/index.js');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('met à jour <title>, meta description et canonical depuis sm_seo_meta', async () => {
    setupScriptTag({
      'data-supabase-url': 'https://demo.supabase.co',
      'data-supabase-key': 'anon-key',
      'data-site-id': 'demo',
      'data-page-type': 'url',
      'data-page-id': '/',
      'data-locale': 'fr',
    });

    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = url.toString();
      if (u.includes('sm_seo_meta')) {
        return new Response(
          JSON.stringify([
            {
              meta_title: 'Accueil Démo',
              meta_description: 'Description démo',
              canonical: 'https://demo.example/',
              og_title: null,
              og_description: null,
              og_image: 'https://demo.example/og.png',
              noindex: false,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.includes('sm_schema_org')) {
        return new Response(
          JSON.stringify([
            { data: { '@context': 'https://schema.org', '@type': 'Organization', name: 'Démo' } },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('[]', { status: 200 });
    }) as typeof fetch;

    await import('../src/overlay/index.js');

    // Laisser le temps aux promesses + DOMContentLoaded
    await new Promise((r) => setTimeout(r, 20));

    expect(document.title).toBe('Accueil Démo');
    expect(document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content).toBe('Description démo');
    expect(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe('https://demo.example/');
    expect(document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content).toBe('https://demo.example/og.png');

    // Schema injecté
    const schemaScript = document.querySelector<HTMLScriptElement>('script[data-sm-overlay-schema]');
    expect(schemaScript).not.toBeNull();
    expect(schemaScript?.textContent).toContain('Organization');
  });
});
