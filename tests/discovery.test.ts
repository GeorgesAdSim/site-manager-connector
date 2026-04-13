/**
 * Tests pour src/core/discovery.ts
 *
 * Mock Supabase :
 *   - sm_introspect_columns  → colonnes de 3 tables (products, product_translations, categories)
 *   - sm_introspect_foreign_keys → FK product_translations.product_id → products.id
 *   - sm_globals.upsert → no-op
 *
 * Vérifie :
 *   - collections générées correctement
 *   - i18n détecté via *_translations
 *   - tables sm_* exclues même si présentes
 */

import { describe, it, expect, vi } from 'vitest';
import { discoverSchema } from '../src/core/discovery.js';
import type { ConnectorConfig } from '../src/types/index.js';

interface MockColumn {
  table_name: string;
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
}

interface MockForeignKey {
  source_table: string;
  source_column: string;
  target_table: string;
  target_column: string;
}

const columns: MockColumn[] = [
  // products
  { table_name: 'products', column_name: 'id', data_type: 'uuid', is_nullable: 'NO', column_default: null },
  { table_name: 'products', column_name: 'slug', data_type: 'text', is_nullable: 'NO', column_default: null },
  { table_name: 'products', column_name: 'price', data_type: 'numeric', is_nullable: 'YES', column_default: null },
  { table_name: 'products', column_name: 'active', data_type: 'boolean', is_nullable: 'NO', column_default: 'true' },
  { table_name: 'products', column_name: 'created_at', data_type: 'timestamp with time zone', is_nullable: 'NO', column_default: 'now()' },

  // product_translations
  { table_name: 'product_translations', column_name: 'id', data_type: 'uuid', is_nullable: 'NO', column_default: null },
  { table_name: 'product_translations', column_name: 'product_id', data_type: 'uuid', is_nullable: 'NO', column_default: null },
  { table_name: 'product_translations', column_name: 'locale', data_type: 'text', is_nullable: 'NO', column_default: null },
  { table_name: 'product_translations', column_name: 'title', data_type: 'text', is_nullable: 'NO', column_default: null },
  { table_name: 'product_translations', column_name: 'description', data_type: 'text', is_nullable: 'YES', column_default: null },

  // categories
  { table_name: 'categories', column_name: 'id', data_type: 'uuid', is_nullable: 'NO', column_default: null },
  { table_name: 'categories', column_name: 'name', data_type: 'text', is_nullable: 'NO', column_default: null },
  { table_name: 'categories', column_name: 'slug', data_type: 'text', is_nullable: 'NO', column_default: null },

  // sm_seo_meta (doit être exclue)
  { table_name: 'sm_seo_meta', column_name: 'id', data_type: 'uuid', is_nullable: 'NO', column_default: null },
  { table_name: 'sm_seo_meta', column_name: 'meta_title', data_type: 'text', is_nullable: 'YES', column_default: null },
  { table_name: 'sm_seo_meta', column_name: 'meta_description', data_type: 'text', is_nullable: 'YES', column_default: null },
];

const foreignKeys: MockForeignKey[] = [
  {
    source_table: 'product_translations',
    source_column: 'product_id',
    target_table: 'products',
    target_column: 'id',
  },
];

/** Construit un mock Supabase pour le discovery. */
function makeMockSupabase() {
  const rpc = vi.fn((fn: string) => {
    if (fn === 'sm_introspect_columns') return Promise.resolve({ data: columns, error: null });
    if (fn === 'sm_introspect_foreign_keys') return Promise.resolve({ data: foreignKeys, error: null });
    return Promise.resolve({ data: null, error: { message: 'unknown' } });
  });

  const from = vi.fn((table: string) => {
    if (table === 'product_translations') {
      return {
        select: vi.fn(() => ({
          limit: vi.fn(() =>
            Promise.resolve({
              data: [
                { locale: 'fr' },
                { locale: 'en' },
                { locale: 'fr' },
                { locale: 'nl' },
              ],
              error: null,
            })
          ),
        })),
      };
    }
    if (table === 'sm_globals') {
      return {
        upsert: vi.fn(() => Promise.resolve({ error: null })),
      };
    }
    return {
      select: vi.fn(() => ({ limit: vi.fn(() => Promise.resolve({ data: [], error: null })) })),
    };
  });

  return { rpc, from };
}

const config: ConnectorConfig = {
  supabaseUrl: 'https://demo.supabase.co',
  supabaseKey: 'anon-key',
  siteId: 'demo',
  defaultLocale: 'fr',
};

describe('discoverSchema', () => {
  it('génère les collections pour les tables métier', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await discoverSchema(supabase as any, config);

    expect(result.content_contract.collections).toHaveProperty('products');
    expect(result.content_contract.collections).toHaveProperty('categories');
  });

  it('exclut les tables sm_*', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await discoverSchema(supabase as any, config);

    expect(result.content_contract.collections).not.toHaveProperty('sm_seo_meta');
  });

  it('exclut les tables de traduction des collections principales', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await discoverSchema(supabase as any, config);

    expect(result.content_contract.collections).not.toHaveProperty('product_translations');
  });

  it('lie products à sa translation_table et sa clé étrangère', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await discoverSchema(supabase as any, config);

    const products = result.content_contract.collections['products'];
    expect(products?.translation_table).toBe('product_translations');
    expect(products?.translation_key).toBe('product_id');
  });

  it('détecte i18n quand une table *_translations existe', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await discoverSchema(supabase as any, config);

    expect(result.i18n_detected).toBe(true);
    expect(result.locales_found).toEqual(expect.arrayContaining(['fr', 'en', 'nl']));
    expect(result.content_contract.i18n.strategy).toBe('translation_table');
  });

  it('détecte le slug field sur products', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await discoverSchema(supabase as any, config);

    expect(result.content_contract.collections['products']?.slug_field).toBe('slug');
  });

  it('extrait le project_ref depuis l\'URL Supabase', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await discoverSchema(supabase as any, config);

    expect(result.content_contract.backend.supabase?.project_ref).toBe('demo');
  });
});
