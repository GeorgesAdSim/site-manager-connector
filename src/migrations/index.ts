/**
 * Migrations — Création des tables sm_* dans le Supabase existant
 *
 * Migration additive : ne touche à rien d'existant.
 * Idempotente : peut être relancée sans risque (IF NOT EXISTS partout).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { MigrationStatus } from '../types/index.js';

/** Les 8 tables sm_* avec leur SQL de création */
const SM_TABLES: Record<string, string> = {
  sm_globals: `
    CREATE TABLE IF NOT EXISTS sm_globals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      key TEXT UNIQUE NOT NULL,
      value JSONB NOT NULL DEFAULT '{}',
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );`,
  sm_seo_meta: `
    CREATE TABLE IF NOT EXISTS sm_seo_meta (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      page_type TEXT NOT NULL,
      page_id TEXT NOT NULL,
      locale TEXT DEFAULT 'fr',
      meta_title TEXT,
      meta_description TEXT,
      focus_keyword TEXT,
      canonical TEXT,
      og_title TEXT,
      og_description TEXT,
      og_image TEXT,
      noindex BOOLEAN DEFAULT false,
      seo_score INT DEFAULT 0,
      score_details JSONB,
      last_audit TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(page_type, page_id, locale)
    );`,
  sm_internal_links: `
    CREATE TABLE IF NOT EXISTS sm_internal_links (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      source_type TEXT NOT NULL,
      source_id TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      anchor_text TEXT,
      context TEXT,
      relevance_score FLOAT,
      auto_generated BOOLEAN DEFAULT false,
      approved BOOLEAN,
      batch_id UUID,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );`,
  sm_schema_org: `
    CREATE TABLE IF NOT EXISTS sm_schema_org (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      page_type TEXT NOT NULL,
      page_id TEXT NOT NULL,
      schema_type TEXT NOT NULL,
      data JSONB NOT NULL,
      auto_generated BOOLEAN DEFAULT true,
      validated BOOLEAN DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );`,
  sm_audit_log: `
    CREATE TABLE IF NOT EXISTS sm_audit_log (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      timestamp TIMESTAMPTZ DEFAULT NOW(),
      tool TEXT NOT NULL,
      action TEXT NOT NULL,
      collection TEXT,
      document_id TEXT,
      changes JSONB,
      status TEXT DEFAULT 'success',
      latency_ms INT
    );`,
  sm_seo_history: `
    CREATE TABLE IF NOT EXISTS sm_seo_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      page_type TEXT NOT NULL,
      page_id TEXT NOT NULL,
      locale TEXT DEFAULT 'fr',
      score INT,
      details JSONB,
      recorded_at TIMESTAMPTZ DEFAULT NOW()
    );`,
  sm_navigation: `
    CREATE TABLE IF NOT EXISTS sm_navigation (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      menu_key TEXT UNIQUE NOT NULL,
      items JSONB NOT NULL DEFAULT '[]',
      locale TEXT DEFAULT 'fr',
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );`,
  sm_analytics_cache: `
    CREATE TABLE IF NOT EXISTS sm_analytics_cache (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      source TEXT NOT NULL,
      metric_key TEXT NOT NULL,
      data JSONB NOT NULL,
      period_start DATE,
      period_end DATE,
      fetched_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(source, metric_key, period_start, period_end)
    );`,
};

const SM_INDEXES: string[] = [
  'CREATE INDEX IF NOT EXISTS idx_seo_meta_page ON sm_seo_meta(page_type, page_id)',
  'CREATE INDEX IF NOT EXISTS idx_seo_meta_locale ON sm_seo_meta(locale)',
  'CREATE INDEX IF NOT EXISTS idx_seo_meta_score ON sm_seo_meta(seo_score)',
  'CREATE INDEX IF NOT EXISTS idx_links_source ON sm_internal_links(source_type, source_id)',
  'CREATE INDEX IF NOT EXISTS idx_links_target ON sm_internal_links(target_type, target_id)',
  'CREATE INDEX IF NOT EXISTS idx_links_approved ON sm_internal_links(approved)',
  'CREATE INDEX IF NOT EXISTS idx_schema_page ON sm_schema_org(page_type, page_id)',
  'CREATE INDEX IF NOT EXISTS idx_audit_tool ON sm_audit_log(tool)',
  'CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON sm_audit_log(timestamp)',
  'CREATE INDEX IF NOT EXISTS idx_seo_history_page ON sm_seo_history(page_type, page_id)',
];

/**
 * RLS policies — idempotentes via DROP POLICY IF EXISTS avant le CREATE.
 *
 *   - Toutes les tables sm_* ont RLS activée.
 *   - service_role (clé privée) : accès complet en SELECT/INSERT/UPDATE/DELETE.
 *   - anon (clé publique) : SELECT uniquement sur sm_seo_meta, sm_schema_org,
 *     sm_navigation ; et SELECT sur sm_internal_links restreint à approved=true.
 */
const SM_RLS_POLICIES: string[] = [
  ...[
    'sm_globals', 'sm_seo_meta', 'sm_internal_links', 'sm_schema_org',
    'sm_audit_log', 'sm_seo_history', 'sm_navigation', 'sm_analytics_cache',
  ].flatMap((t) => [
    `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`,
    `DROP POLICY IF EXISTS "sm_service_role_all_${t}" ON ${t};`,
    `CREATE POLICY "sm_service_role_all_${t}" ON ${t} FOR ALL TO service_role USING (true) WITH CHECK (true);`,
  ]),
  ...['sm_seo_meta', 'sm_schema_org', 'sm_navigation'].flatMap((t) => [
    `DROP POLICY IF EXISTS "sm_anon_read_${t}" ON ${t};`,
    `CREATE POLICY "sm_anon_read_${t}" ON ${t} FOR SELECT TO anon USING (true);`,
  ]),
  `DROP POLICY IF EXISTS "sm_anon_read_sm_internal_links" ON sm_internal_links;`,
  `CREATE POLICY "sm_anon_read_sm_internal_links" ON sm_internal_links FOR SELECT TO anon USING (approved = true);`,
];

const SM_FUNCTIONS: string[] = [
  `CREATE OR REPLACE FUNCTION sm_introspect_columns()
  RETURNS TABLE(table_name TEXT, column_name TEXT, data_type TEXT, is_nullable TEXT, column_default TEXT)
  LANGUAGE sql SECURITY DEFINER AS $$
    SELECT c.table_name::TEXT, c.column_name::TEXT, c.data_type::TEXT, c.is_nullable::TEXT, c.column_default::TEXT
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
    ORDER BY c.table_name, c.ordinal_position;
  $$;`,
  `CREATE OR REPLACE FUNCTION sm_introspect_foreign_keys()
  RETURNS TABLE(source_table TEXT, source_column TEXT, target_table TEXT, target_column TEXT)
  LANGUAGE sql SECURITY DEFINER AS $$
    SELECT tc.table_name::TEXT, kcu.column_name::TEXT, ccu.table_name::TEXT, ccu.column_name::TEXT
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
    JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public';
  $$;`,
];

export async function checkMigrationStatus(supabase: SupabaseClient): Promise<MigrationStatus> {
  const tablesCreated: string[] = [];
  for (const tableName of Object.keys(SM_TABLES)) {
    try {
      const { error } = await supabase.from(tableName).select('id').limit(0);
      if (!error) tablesCreated.push(tableName);
    } catch { /* table n'existe pas */ }
  }
  return { tables_created: tablesCreated, tables_existing: tablesCreated, tables_failed: [], indexes_created: [], total_duration_ms: 0 };
}

export async function runMigrations(supabase: SupabaseClient, debug?: boolean): Promise<MigrationStatus> {
  const start = Date.now();
  const result: MigrationStatus = { tables_created: [], tables_existing: [], tables_failed: [], indexes_created: [], total_duration_ms: 0 };

  for (const [name, sql] of Object.entries(SM_TABLES)) {
    try {
      const { error } = await supabase.rpc('exec_sql', { query: sql });
      if (error) {
        const { error: check } = await supabase.from(name).select('id').limit(0);
        if (!check) result.tables_existing.push(name);
        else { result.tables_failed.push(name); if (debug) console.warn(`[SM Migration] Échec ${name}:`, error.message); }
      } else {
        result.tables_created.push(name);
        if (debug) console.log(`[SM Migration] ✓ ${name}`);
      }
    } catch { result.tables_failed.push(name); }
  }

  for (const sql of SM_INDEXES) {
    try { await supabase.rpc('exec_sql', { query: sql }); const m = sql.match(/INDEX\s+IF\s+NOT\s+EXISTS\s+(\w+)/i); if (m) result.indexes_created.push(m[1]); } catch {}
  }
  for (const sql of SM_FUNCTIONS) { try { await supabase.rpc('exec_sql', { query: sql }); } catch {} }
  for (const sql of SM_RLS_POLICIES) { try { await supabase.rpc('exec_sql', { query: sql }); } catch {} }

  try {
    await supabase.from('sm_globals').upsert(
      [{ key: 'site_config', value: {} }, { key: 'seo_config', value: { score_threshold: 50 } }, { key: 'navigation', value: { main: [], footer: [] } }],
      { onConflict: 'key', ignoreDuplicates: true }
    );
  } catch {}

  result.total_duration_ms = Date.now() - start;
  if (debug) console.log(`[SM Migration] Terminé en ${result.total_duration_ms}ms — ${result.tables_created.length} créées, ${result.tables_existing.length} existantes, ${result.tables_failed.length} échouées.`);
  return result;
}

export function generateMigrationSQL(): string {
  return [
    '-- @adsim/site-manager-connector — Migration additive',
    `-- Généré le ${new Date().toISOString()}`,
    '-- IF NOT EXISTS partout — safe à relancer\n',
    '-- ═══ TABLES ═══',
    ...Object.values(SM_TABLES),
    '\n-- ═══ INDEX ═══',
    ...SM_INDEXES.map(s => s + ';'),
    '\n-- ═══ FUNCTIONS ═══',
    ...SM_FUNCTIONS,
    '\n-- ═══ RLS POLICIES ═══',
    ...SM_RLS_POLICIES,
  ].join('\n');
}
