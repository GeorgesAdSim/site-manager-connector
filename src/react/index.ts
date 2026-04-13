/**
 * Composants React pour le Site Manager Connector
 *
 * <SeoHead />         — Injecte les meta SEO depuis sm_seo_meta
 * <SchemaInjector />  — Injecte les JSON-LD depuis sm_schema_org
 * <RelatedLinks />    — Affiche les liens internes depuis sm_internal_links
 * <DynamicContent />  — Rend du contenu éditable depuis sm_globals ou une collection
 */

export { SeoHead } from './SeoHead.js';
export { SchemaInjector } from './SchemaInjector.js';
export { RelatedLinks } from './RelatedLinks.js';
export { DynamicContent } from './DynamicContent.js';
export { useSmSeo } from './hooks/useSmSeo.js';
export { useSmSchema } from './hooks/useSmSchema.js';
export { useSmLinks } from './hooks/useSmLinks.js';
export { useSmGlobal } from './hooks/useSmGlobal.js';
