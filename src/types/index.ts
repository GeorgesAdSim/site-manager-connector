/**
 * @adsim/site-manager-connector — Type definitions
 *
 * Types partagés entre le Connector côté site et le MCP Server côté agence.
 * Le Content Contract est la pièce centrale : il décrit comment le MCP
 * peut opérer un site donné.
 */

// ─── Configuration du Connector ────────────────────────────────────

export interface ConnectorConfig {
  /** URL du projet Supabase (ex: https://xxx.supabase.co) */
  supabaseUrl: string;
  /** Clé anon Supabase (publique, côté client) */
  supabaseKey: string;
  /** Identifiant unique du site (slug, ex: 'jac-machines') */
  siteId: string;
  /** URL de production du site */
  siteUrl?: string;
  /** Locale par défaut */
  defaultLocale?: string;
  /** Activer l'auto-migration des tables sm_* au premier init */
  autoMigrate?: boolean;
  /** Activer l'auto-discovery du Content Contract */
  autoDiscover?: boolean;
  /** Mode debug (log les requêtes Supabase) */
  debug?: boolean;
}

// ─── Content Contract ──────────────────────────────────────────────

export interface ContentContract {
  $schema: string;
  version: string;
  site: SiteConfig;
  content_mode: 'supabase' | 'files' | 'local';
  backend: BackendConfig;
  deploy?: DeployConfig;
  globals: Record<string, GlobalDefinition>;
  collections: Record<string, CollectionDefinition>;
  i18n: I18nConfig;
  media?: MediaConfig;
  seo: SeoConfig;
}

export interface SiteConfig {
  name: string;
  url: string;
  stack: 'react-vite' | 'next' | 'astro' | 'static' | 'other';
  onboarding_mode: 'new' | 'existing_supabase' | 'existing_files' | 'overlay';
}

export interface BackendConfig {
  supabase?: {
    project_ref: string;
    url: string;
  };
  files?: {
    repo: string;
    branch: string;
    base_path: string;
    format: 'json' | 'markdown';
  };
}

export interface DeployConfig {
  provider: 'netlify' | 'vercel' | 'custom';
  site_id?: string;
  auto_deploy: boolean;
}

export interface FieldDefinition {
  type:
    | 'string'
    | 'number'
    | 'boolean'
    | 'richtext'
    | 'date'
    | 'url'
    | 'email'
    | 'object'
    | 'array'
    | 'enum'
    | 'relation';
  required?: boolean;
  translatable?: boolean;
  max?: number;
  format?: string;
  default?: unknown;
  values?: string[];
}

export interface GlobalDefinition {
  table: string;
  fields: Record<string, FieldDefinition>;
}

export interface CollectionDefinition {
  table: string;
  path?: string;
  slug_field: string;
  translation_table?: string;
  translation_key?: string;
  fields: Record<string, FieldDefinition>;
}

export interface I18nConfig {
  enabled: boolean;
  default_locale: string;
  locales: string[];
  strategy: 'suffix' | 'translation_table' | 'column';
  seo_sync: boolean;
}

export interface MediaConfig {
  path: string;
  storage: 'supabase_storage' | 'local' | 'cdn';
  max_size_kb?: number;
  formats?: string[];
  breakpoints?: number[];
}

export interface SeoConfig {
  score_threshold: number;
  auto_sitemap: boolean;
  auto_schema: boolean;
  gsc_property?: string;
}

// ─── Tables sm_* ──────────────────────────────────────────────────

export interface SmSeoMeta {
  id: string;
  page_type: string;
  page_id: string;
  locale: string;
  meta_title: string | null;
  meta_description: string | null;
  focus_keyword: string | null;
  canonical: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  noindex: boolean;
  seo_score: number;
  score_details: Record<string, unknown> | null;
  last_audit: string | null;
  created_at: string;
  updated_at: string;
}

export interface SmInternalLink {
  id: string;
  source_type: string;
  source_id: string;
  target_type: string;
  target_id: string;
  anchor_text: string | null;
  context: string | null;
  relevance_score: number | null;
  auto_generated: boolean;
  approved: boolean | null;
  batch_id: string | null;
  created_at: string;
}

export interface SmSchemaOrg {
  id: string;
  page_type: string;
  page_id: string;
  schema_type: string;
  data: Record<string, unknown>;
  auto_generated: boolean;
  validated: boolean;
  created_at: string;
}

export interface SmAuditLog {
  id: string;
  timestamp: string;
  tool: string;
  action: string;
  collection: string | null;
  document_id: string | null;
  changes: Record<string, unknown> | null;
  status: 'success' | 'error';
  latency_ms: number | null;
}

export interface SmGlobal {
  id: string;
  key: string;
  value: Record<string, unknown>;
  updated_at: string;
}

// ─── Migration status ──────────────────────────────────────────────

export interface MigrationStatus {
  tables_created: string[];
  tables_existing: string[];
  tables_failed: string[];
  indexes_created: string[];
  total_duration_ms: number;
}

// ─── Discovery result ──────────────────────────────────────────────

export interface DiscoveryResult {
  tables_found: number;
  collections_mapped: number;
  i18n_detected: boolean;
  locales_found: string[];
  content_contract: ContentContract;
}
