/**
 * Tests unitaires des hooks React.
 *
 * Mock @supabase/supabase-js pour contrôler les données renvoyées par .from().
 * Utilise @testing-library/react.renderHook pour monter les hooks.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

// ─── État partagé du mock ─────────────────────────────────────────
interface MockState {
  seoRow: unknown;
  linksRows: unknown[];
  /** Capture les chaînes d'appels .eq pour vérifier les filtres */
  lastEqCalls: Array<[string, unknown]>;
}

const mockState: MockState = {
  seoRow: null,
  linksRows: [],
  lastEqCalls: [],
};

vi.mock('@supabase/supabase-js', () => {
  function chainableQuery(result: () => Promise<{ data: unknown; error: null }>) {
    const proxy: Record<string, unknown> = {};
    proxy.select = vi.fn(() => proxy);
    proxy.eq = vi.fn((col: string, val: unknown) => {
      mockState.lastEqCalls.push([col, val]);
      return proxy;
    });
    proxy.order = vi.fn(() => proxy);
    proxy.limit = vi.fn(() => result());
    proxy.maybeSingle = vi.fn(() => result());
    proxy.then = (onFulfilled: (v: { data: unknown; error: null }) => unknown) => result().then(onFulfilled);
    return proxy;
  }

  const createClient = vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'sm_seo_meta') {
        return chainableQuery(() => Promise.resolve({ data: mockState.seoRow, error: null }));
      }
      if (table === 'sm_internal_links') {
        return chainableQuery(() => Promise.resolve({ data: mockState.linksRows, error: null }));
      }
      if (table === 'sm_globals') {
        return {
          ...chainableQuery(() => Promise.resolve({ data: null, error: null })),
          upsert: vi.fn(() => Promise.resolve({ data: null, error: null })),
        };
      }
      return chainableQuery(() => Promise.resolve({ data: null, error: null }));
    }),
    rpc: vi.fn(() => Promise.resolve({ data: null, error: { message: 'no rpc' } })),
  }));

  return { createClient };
});

import { SiteManagerConnector } from '../src/core/connector.js';
import { useSmSeo } from '../src/react/hooks/useSmSeo.js';
import { useSmLinks } from '../src/react/hooks/useSmLinks.js';

async function initConnector() {
  await SiteManagerConnector.init({
    supabaseUrl: 'https://demo.supabase.co',
    supabaseKey: 'anon-key',
    siteId: 'demo',
    autoMigrate: false,
    autoDiscover: false,
  });
}

describe('useSmSeo', () => {
  beforeEach(() => {
    SiteManagerConnector._reset();
    mockState.seoRow = null;
    mockState.linksRows = [];
    mockState.lastEqCalls = [];
  });

  it('retourne null si le Connector n\'est pas initialisé', async () => {
    const { result } = renderHook(() => useSmSeo({ pageType: 'page', pageId: 'home' }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.seo).toBeNull();
  });

  it('retourne null si aucune donnée en base', async () => {
    await initConnector();
    mockState.seoRow = null;
    const { result } = renderHook(() => useSmSeo({ pageType: 'page', pageId: 'home' }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.seo).toBeNull();
  });

  it('retourne les meta si présentes en base', async () => {
    await initConnector();
    mockState.seoRow = {
      id: '1',
      page_type: 'page',
      page_id: 'home',
      locale: 'fr',
      meta_title: 'Accueil',
      meta_description: 'Bienvenue',
      focus_keyword: null,
      canonical: null,
      og_title: null,
      og_description: null,
      og_image: null,
      noindex: false,
      seo_score: 80,
      score_details: null,
      last_audit: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const { result } = renderHook(() => useSmSeo({ pageType: 'page', pageId: 'home' }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.seo?.meta_title).toBe('Accueil');
    expect(result.current.seo?.seo_score).toBe(80);
  });
});

describe('useSmLinks', () => {
  beforeEach(() => {
    SiteManagerConnector._reset();
    mockState.linksRows = [];
    mockState.lastEqCalls = [];
  });

  it('filtre par approved=true par défaut', async () => {
    await initConnector();
    mockState.linksRows = [
      {
        id: '1',
        source_type: 'machines',
        source_id: 'pico',
        target_type: 'machines',
        target_id: 'nano',
        anchor_text: 'voir aussi',
        context: null,
        relevance_score: 0.9,
        auto_generated: true,
        approved: true,
        batch_id: null,
        created_at: '2026-01-01T00:00:00Z',
      },
    ];

    const { result } = renderHook(() =>
      useSmLinks({ sourceType: 'machines', sourceId: 'pico' })
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    // Vérifie que .eq('approved', true) a bien été appelé
    const approvedCall = mockState.lastEqCalls.find(([col]) => col === 'approved');
    expect(approvedCall).toBeDefined();
    expect(approvedCall?.[1]).toBe(true);
    expect(result.current.links.length).toBe(1);
  });

  it('ne filtre pas par approved quand onlyApproved=false', async () => {
    await initConnector();
    mockState.linksRows = [];

    renderHook(() =>
      useSmLinks({ sourceType: 'machines', sourceId: 'pico', onlyApproved: false })
    );

    // Laisser le temps au useEffect
    await new Promise((r) => setTimeout(r, 10));
    const approvedCall = mockState.lastEqCalls.find(([col]) => col === 'approved');
    expect(approvedCall).toBeUndefined();
  });
});

// Shim : React doit être utilisé pour que TSX soit trait cohérent
void React;
