// Core
export { SiteManagerConnector } from './core/connector.js';
export { discoverSchema } from './core/discovery.js';

// Migrations
export { runMigrations, checkMigrationStatus, generateMigrationSQL } from './migrations/index.js';

// Types
export type {
  ConnectorConfig,
  ContentContract,
  SiteConfig,
  BackendConfig,
  DeployConfig,
  FieldDefinition,
  GlobalDefinition,
  CollectionDefinition,
  I18nConfig,
  MediaConfig,
  SeoConfig,
  SmSeoMeta,
  SmInternalLink,
  SmSchemaOrg,
  SmAuditLog,
  SmGlobal,
  MigrationStatus,
  DiscoveryResult,
} from './types/index.js';
