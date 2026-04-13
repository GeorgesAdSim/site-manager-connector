/**
 * Tests pour src/core/connector.ts
 *
 * Mock @supabase/supabase-js pour éviter les appels réseau.
 * Vérifie le comportement du singleton SiteManagerConnector.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock du client Supabase : accepte toutes les méthodes utilisées par le Connector.
vi.mock('@supabase/supabase-js', () => {
  const makeClient = () => ({
    from: vi.fn((_table: string) => ({
      select: vi.fn(() => ({
        limit: vi.fn(() => Promise.resolve({ data: [], error: null })),
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
        })),
      })),
      upsert: vi.fn(() => Promise.resolve({ data: null, error: null })),
    })),
    rpc: vi.fn(() => Promise.resolve({ data: null, error: { message: 'no rpc' } })),
  });
  return { createClient: vi.fn(() => makeClient()) };
});

import { SiteManagerConnector } from '../src/core/connector.js';

describe('SiteManagerConnector', () => {
  beforeEach(() => {
    SiteManagerConnector._reset();
  });

  it('s\'initialise sans erreur avec une config valide', async () => {
    await SiteManagerConnector.init({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseKey: 'anon-key',
      siteId: 'demo',
      autoMigrate: false,
      autoDiscover: false,
    });
    expect(SiteManagerConnector.isInitialized()).toBe(true);
  });

  it('ne réinitialise pas deux fois', async () => {
    await SiteManagerConnector.init({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseKey: 'anon-key',
      siteId: 'demo-1',
      autoMigrate: false,
      autoDiscover: false,
    });

    // Deuxième appel avec un siteId différent : la config reste la première
    await SiteManagerConnector.init({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseKey: 'anon-key',
      siteId: 'demo-2',
      autoMigrate: false,
      autoDiscover: false,
    });

    expect(SiteManagerConnector.getConfig().siteId).toBe('demo-1');
  });

  it('getSupabase() throw si pas initialisé', () => {
    expect(() => SiteManagerConnector.getSupabase()).toThrow(/Non initialisé/);
  });

  it('getConfig() throw si pas initialisé', () => {
    expect(() => SiteManagerConnector.getConfig()).toThrow(/Non initialisé/);
  });

  it('getContentContract() retourne null si pas initialisé (ne throw pas)', () => {
    expect(SiteManagerConnector.getContentContract()).toBeNull();
  });

  it('_reset() permet de réinitialiser', async () => {
    await SiteManagerConnector.init({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseKey: 'anon-key',
      siteId: 'first',
      autoMigrate: false,
      autoDiscover: false,
    });
    expect(SiteManagerConnector.isInitialized()).toBe(true);

    SiteManagerConnector._reset();
    expect(SiteManagerConnector.isInitialized()).toBe(false);

    await SiteManagerConnector.init({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseKey: 'anon-key',
      siteId: 'second',
      autoMigrate: false,
      autoDiscover: false,
    });
    expect(SiteManagerConnector.getConfig().siteId).toBe('second');
  });
});
