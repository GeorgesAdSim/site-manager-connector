/**
 * Tests pour src/migrations/index.ts
 *
 * Vérifie que :
 *   - generateMigrationSQL() contient les 8 tables, les 10 index et IF NOT EXISTS partout
 *   - checkMigrationStatus() est idempotent (même résultat sur plusieurs appels)
 */

import { describe, it, expect, vi } from 'vitest';
import { generateMigrationSQL, checkMigrationStatus } from '../src/migrations/index.js';

describe('generateMigrationSQL', () => {
  const sql = generateMigrationSQL();

  it('contient les 8 tables sm_*', () => {
    const expectedTables = [
      'sm_globals',
      'sm_seo_meta',
      'sm_internal_links',
      'sm_schema_org',
      'sm_audit_log',
      'sm_seo_history',
      'sm_navigation',
      'sm_analytics_cache',
    ];
    for (const t of expectedTables) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${t}`);
    }
  });

  it('contient au moins 10 index', () => {
    const indexMatches = sql.match(/CREATE INDEX IF NOT EXISTS/g) ?? [];
    expect(indexMatches.length).toBeGreaterThanOrEqual(10);
  });

  it('utilise IF NOT EXISTS sur toutes les tables', () => {
    const createTableCount = (sql.match(/CREATE TABLE/g) ?? []).length;
    const ifNotExistsTableCount = (sql.match(/CREATE TABLE IF NOT EXISTS/g) ?? []).length;
    expect(ifNotExistsTableCount).toBe(createTableCount);
  });

  it('déclare les fonctions RPC sm_introspect_columns et sm_introspect_foreign_keys', () => {
    expect(sql).toContain('sm_introspect_columns');
    expect(sql).toContain('sm_introspect_foreign_keys');
  });

  it('inclut une contrainte UNIQUE sur sm_seo_meta (page_type, page_id, locale)', () => {
    expect(sql).toMatch(/UNIQUE\s*\(\s*page_type\s*,\s*page_id\s*,\s*locale\s*\)/);
  });

  it('active RLS sur toutes les tables sm_*', () => {
    const expected = [
      'sm_globals', 'sm_seo_meta', 'sm_internal_links', 'sm_schema_org',
      'sm_audit_log', 'sm_seo_history', 'sm_navigation', 'sm_analytics_cache',
    ];
    for (const t of expected) {
      expect(sql).toContain(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
    }
  });

  it('crée une policy service_role pour chaque table', () => {
    const serviceRoleMatches = sql.match(/sm_service_role_all_sm_/g) ?? [];
    // 8 DROP + 8 CREATE = 16 occurrences du préfixe de nom
    expect(serviceRoleMatches.length).toBeGreaterThanOrEqual(16);
  });

  it('crée une policy anon SELECT pour sm_seo_meta, sm_schema_org, sm_navigation', () => {
    for (const t of ['sm_seo_meta', 'sm_schema_org', 'sm_navigation']) {
      expect(sql).toContain(`CREATE POLICY "sm_anon_read_${t}" ON ${t} FOR SELECT TO anon`);
    }
  });

  it('restreint la policy anon sur sm_internal_links aux lignes approved=true', () => {
    expect(sql).toMatch(/sm_anon_read_sm_internal_links.*approved = true/s);
  });
});

describe('checkMigrationStatus', () => {
  /**
   * Mock Supabase : toutes les tables existent sauf sm_analytics_cache.
   * Vérifie que les appels successifs renvoient le même résultat.
   */
  function makeMockSupabase() {
    return {
      from: vi.fn((table: string) => ({
        select: vi.fn(() => ({
          limit: vi.fn(() =>
            Promise.resolve({
              error: table === 'sm_analytics_cache' ? { message: 'missing' } : null,
              data: null,
            })
          ),
        })),
      })),
    };
  }

  it('retourne la liste des tables existantes', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const status = await checkMigrationStatus(supabase as any);
    expect(status.tables_existing).toContain('sm_globals');
    expect(status.tables_existing).not.toContain('sm_analytics_cache');
    expect(status.tables_existing.length).toBe(7);
  });

  it('est idempotent (appels successifs = mêmes résultats)', async () => {
    const supabase = makeMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const first = await checkMigrationStatus(supabase as any);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const second = await checkMigrationStatus(supabase as any);
    expect(second.tables_existing).toEqual(first.tables_existing);
    expect(second.tables_failed).toEqual(first.tables_failed);
  });
});
