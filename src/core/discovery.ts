/**
 * Schema Discovery — Introspection automatique du Supabase existant
 *
 * Analyse les tables, colonnes, types et foreign keys pour générer
 * un Content Contract. Détecte automatiquement les patterns i18n,
 * les tables de contenu, les médias, etc.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ConnectorConfig,
  ContentContract,
  CollectionDefinition,
  FieldDefinition,
  DiscoveryResult,
} from '../types/index.js';

/** Tables système à ignorer lors du discovery */
const SYSTEM_TABLES = new Set([
  'sm_seo_meta',
  'sm_internal_links',
  'sm_schema_org',
  'sm_audit_log',
  'sm_seo_history',
  'sm_globals',
  'sm_navigation',
  'sm_analytics_cache',
  'sm_form_submissions',
  // Supabase internes
  'schema_migrations',
  'buckets',
  'objects',
  's3_multipart_uploads',
  's3_multipart_uploads_parts',
  'hooks',
  'http_request_queue',
  'secrets',
  'audit_log_entries',
  'mfa_amr_claims',
  'mfa_challenges',
  'mfa_factors',
  'flow_state',
  'identities',
  'instances',
  'refresh_tokens',
  'saml_providers',
  'saml_relay_states',
  'sessions',
  'sso_domains',
  'sso_providers',
  'users',
  'one_time_tokens',
]);

/** Patterns courants de tables de traduction */
const TRANSLATION_PATTERNS = [
  /_translations$/,
  /_i18n$/,
  /_locales$/,
  /_lang$/,
];

/** Types PostgreSQL → types Content Contract */
const PG_TYPE_MAP: Record<string, FieldDefinition['type']> = {
  text: 'string',
  varchar: 'string',
  'character varying': 'string',
  integer: 'number',
  bigint: 'number',
  smallint: 'number',
  numeric: 'number',
  'double precision': 'number',
  real: 'number',
  boolean: 'boolean',
  jsonb: 'object',
  json: 'object',
  timestamp: 'date',
  'timestamp with time zone': 'date',
  'timestamp without time zone': 'date',
  date: 'date',
  uuid: 'string',
  'ARRAY': 'array',
};

interface TableColumn {
  table_name: string;
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
}

interface ForeignKey {
  source_table: string;
  source_column: string;
  target_table: string;
  target_column: string;
}

export async function discoverSchema(
  supabase: SupabaseClient,
  config: ConnectorConfig
): Promise<DiscoveryResult> {
  const debug = config.debug ?? false;

  // 1. Récupérer toutes les tables et colonnes du schema public
  const columns = await fetchColumns(supabase);
  const foreignKeys = await fetchForeignKeys(supabase);

  // 2. Grouper par table
  const tableMap = new Map<string, TableColumn[]>();
  for (const col of columns) {
    if (SYSTEM_TABLES.has(col.table_name)) continue;
    const existing = tableMap.get(col.table_name) ?? [];
    existing.push(col);
    tableMap.set(col.table_name, existing);
  }

  if (debug) console.log(`[SM Discovery] ${tableMap.size} tables trouvées (hors système).`);

  // 3. Détecter les tables de traduction
  const translationTables = new Set<string>();
  for (const tableName of tableMap.keys()) {
    if (TRANSLATION_PATTERNS.some((p) => p.test(tableName))) {
      translationTables.add(tableName);
    }
  }

  // 4. Détecter les locales présentes
  const locales = await detectLocales(supabase, tableMap, translationTables);

  // 5. Mapper les collections
  const collections: Record<string, CollectionDefinition> = {};
  for (const [tableName, cols] of tableMap) {
    if (translationTables.has(tableName)) continue; // traitée comme table liée

    // Trouver la table de traduction associée
    const translationTable = findTranslationTable(tableName, translationTables);
    const translationFk = translationTable
      ? findTranslationForeignKey(tableName, translationTable, foreignKeys)
      : undefined;

    // Détecter le slug field
    const slugField = detectSlugField(cols);

    // Mapper les champs
    const fields: Record<string, FieldDefinition> = {};
    for (const col of cols) {
      if (['id', 'created_at', 'updated_at'].includes(col.column_name)) continue;
      fields[col.column_name] = mapColumnToField(col);
    }

    // Ne garder que les tables avec au moins 2 champs utiles
    if (Object.keys(fields).length < 2) continue;

    collections[tableName] = {
      table: tableName,
      slug_field: slugField ?? 'id',
      ...(translationTable && { translation_table: translationTable }),
      ...(translationFk && { translation_key: translationFk }),
      fields,
    };
  }

  // 6. Construire le Content Contract
  const contentContract: ContentContract = {
    $schema: 'https://adsim.be/schemas/content-contract-v1.json',
    version: '1.0',
    site: {
      name: config.siteId,
      url: config.siteUrl ?? '',
      stack: 'react-vite',
      onboarding_mode: 'existing_supabase',
    },
    content_mode: 'supabase',
    backend: {
      supabase: {
        project_ref: extractProjectRef(config.supabaseUrl),
        url: config.supabaseUrl,
      },
    },
    globals: {},
    collections,
    i18n: {
      enabled: locales.length > 1,
      default_locale: config.defaultLocale ?? 'fr',
      locales,
      strategy: translationTables.size > 0 ? 'translation_table' : 'suffix',
      seo_sync: true,
    },
    seo: {
      score_threshold: 50,
      auto_sitemap: true,
      auto_schema: true,
    },
  };

  // 7. Persister dans sm_globals
  try {
    await supabase.from('sm_globals').upsert(
      {
        key: '_content_contract',
        value: contentContract,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (debug) console.log('[SM Discovery] Content Contract persisté dans sm_globals.');
  } catch {
    if (debug) console.warn('[SM Discovery] Impossible de persister le Content Contract.');
  }

  return {
    tables_found: tableMap.size,
    collections_mapped: Object.keys(collections).length,
    i18n_detected: locales.length > 1,
    locales_found: locales,
    content_contract: contentContract,
  };
}

// ─── Helpers ───────────────────────────────────────────────────────

async function fetchColumns(supabase: SupabaseClient): Promise<TableColumn[]> {
  const { data, error } = await supabase.rpc('sm_introspect_columns');
  if (error || !data) {
    // Fallback : requête directe information_schema
    const { data: fallback } = await supabase
      .from('information_schema.columns' as never)
      .select('table_name,column_name,data_type,is_nullable,column_default')
      .eq('table_schema', 'public');
    return (fallback as TableColumn[]) ?? [];
  }
  return data as TableColumn[];
}

async function fetchForeignKeys(supabase: SupabaseClient): Promise<ForeignKey[]> {
  const { data } = await supabase.rpc('sm_introspect_foreign_keys');
  return (data as ForeignKey[]) ?? [];
}

async function detectLocales(
  supabase: SupabaseClient,
  tableMap: Map<string, TableColumn[]>,
  translationTables: Set<string>
): Promise<string[]> {
  // Chercher une colonne 'locale' ou 'lang' dans les tables de traduction
  for (const tableName of translationTables) {
    const cols = tableMap.get(tableName);
    const localeCol = cols?.find((c) =>
      ['locale', 'lang', 'language', 'language_code'].includes(c.column_name)
    );
    if (localeCol) {
      const { data } = await supabase
        .from(tableName)
        .select(localeCol.column_name)
        .limit(100);
      if (data) {
        const rows = data as unknown as Array<Record<string, string>>;
        const uniqueLocales = [
          ...new Set(rows.map((r) => r[localeCol.column_name]).filter(Boolean)),
        ];
        if (uniqueLocales.length > 0) return uniqueLocales as string[];
      }
    }
  }
  return ['fr'];
}

function findTranslationTable(
  tableName: string,
  translationTables: Set<string>
): string | undefined {
  // Version plurielle ("products") et version singulière ("product") pour couvrir
  // les conventions courantes (Rails/Sequelize pluriel, Strapi/Prisma singulier).
  const singular = tableName.endsWith('s') ? tableName.slice(0, -1) : tableName;
  const bases = singular === tableName ? [tableName] : [tableName, singular];

  const candidates = bases.flatMap((b) => [
    `${b}_translations`,
    `${b}_i18n`,
    `${b}_locales`,
  ]);
  return candidates.find((c) => translationTables.has(c));
}

function findTranslationForeignKey(
  mainTable: string,
  translationTable: string,
  foreignKeys: ForeignKey[]
): string | undefined {
  const fk = foreignKeys.find(
    (k) => k.source_table === translationTable && k.target_table === mainTable
  );
  return fk?.source_column;
}

function detectSlugField(cols: TableColumn[]): string | undefined {
  const candidates = ['slug', 'url_slug', 'link_rewrite', 'handle', 'permalink'];
  const col = cols.find((c) => candidates.includes(c.column_name));
  if (col) return col.column_name;
  // Fallback : chercher un champ 'name' ou 'title'
  const nameCol = cols.find((c) => ['name', 'title'].includes(c.column_name));
  return nameCol?.column_name;
}

function mapColumnToField(col: TableColumn): FieldDefinition {
  const pgType = col.data_type.toLowerCase();
  const type = PG_TYPE_MAP[pgType] ?? 'string';
  return {
    type,
    required: col.is_nullable === 'NO',
    ...(col.column_name.includes('email') && { format: 'email' }),
    ...(col.column_name.includes('url') && { format: 'url' }),
    ...(col.column_name.includes('phone') && { format: 'phone' }),
  };
}

function extractProjectRef(supabaseUrl: string): string {
  const match = supabaseUrl.match(/https?:\/\/([^.]+)\.supabase/);
  return match?.[1] ?? '';
}
