#!/usr/bin/env node

/**
 * CLI @adsim/site-manager-connector
 *
 * Commandes :
 *   npx sm-connector migrate   — Crée les tables sm_* dans Supabase
 *   npx sm-connector discover  — Introspère le schema et génère le Content Contract
 *   npx sm-connector sql       — Affiche le SQL brut de migration (pour copier dans le dashboard)
 *   npx sm-connector status    — Vérifie quelles tables existent
 */

import { createClient } from '@supabase/supabase-js';
import { runMigrations, checkMigrationStatus, generateMigrationSQL } from '../migrations/index.js';
import { discoverSchema } from '../core/discovery.js';
import type { ConnectorConfig } from '../types/index.js';

const HELP = `
@adsim/site-manager-connector CLI

Commandes :
  migrate    Crée les tables sm_* dans votre Supabase (additive, safe)
  discover   Introspère le schema et génère le Content Contract
  sql        Affiche le SQL brut de migration
  status     Vérifie quelles tables sm_* existent

Variables d'environnement requises :
  SUPABASE_URL    URL du projet Supabase
  SUPABASE_KEY    Service role key (pour les migrations)
  SITE_ID         Identifiant du site (slug)

Exemple :
  SUPABASE_URL=https://xxx.supabase.co SUPABASE_KEY=eyJ... SITE_ID=mon-site npx sm-connector migrate
`;

async function main() {
  const command = process.argv[2];

  if (!command || command === '--help' || command === '-h') {
    console.log(HELP);
    process.exit(0);
  }

  if (command === 'sql') {
    console.log(generateMigrationSQL());
    process.exit(0);
  }

  // Pour les autres commandes, on a besoin de Supabase
  const supabaseUrl = process.env['SUPABASE_URL'];
  const supabaseKey = process.env['SUPABASE_KEY'];
  const siteId = process.env['SITE_ID'] ?? 'default';

  if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Variables SUPABASE_URL et SUPABASE_KEY requises.');
    console.error('   Voir : npx sm-connector --help');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  const config: ConnectorConfig = {
    supabaseUrl,
    supabaseKey,
    siteId,
    debug: true,
  };

  switch (command) {
    case 'migrate': {
      console.log('🔧 Migration des tables sm_*...\n');
      const result = await runMigrations(supabase, true);
      console.log('\n✅ Migration terminée :');
      console.log(`   Créées : ${result.tables_created.join(', ') || 'aucune'}`);
      console.log(`   Existantes : ${result.tables_existing.join(', ') || 'aucune'}`);
      if (result.tables_failed.length > 0) {
        console.log(`   ❌ Échouées : ${result.tables_failed.join(', ')}`);
        console.log('\n   💡 Si la migration échoue, copiez le SQL dans votre dashboard Supabase :');
        console.log('      npx sm-connector sql');
      }
      console.log(`   Durée : ${result.total_duration_ms}ms`);
      break;
    }

    case 'discover': {
      console.log('🔍 Discovery du schema Supabase...\n');
      const result = await discoverSchema(supabase, config);
      console.log('\n✅ Discovery terminé :');
      console.log(`   Tables analysées : ${result.tables_found}`);
      console.log(`   Collections mappées : ${result.collections_mapped}`);
      console.log(`   i18n détecté : ${result.i18n_detected ? 'oui' : 'non'}`);
      if (result.i18n_detected) {
        console.log(`   Locales : ${result.locales_found.join(', ')}`);
      }
      console.log('\n   Content Contract stocké dans sm_globals._content_contract');
      console.log('\n   Collections :');
      for (const [name, col] of Object.entries(result.content_contract.collections)) {
        const fieldCount = Object.keys(col.fields).length;
        console.log(`     - ${name} (table: ${col.table}, ${fieldCount} champs, slug: ${col.slug_field})`);
      }
      break;
    }

    case 'status': {
      console.log('📊 Vérification des tables sm_*...\n');
      const status = await checkMigrationStatus(supabase);
      const allTables = [
        'sm_globals', 'sm_seo_meta', 'sm_internal_links', 'sm_schema_org',
        'sm_audit_log', 'sm_seo_history', 'sm_navigation', 'sm_analytics_cache',
      ];
      for (const table of allTables) {
        const exists = status.tables_existing.includes(table);
        console.log(`   ${exists ? '✅' : '❌'} ${table}`);
      }
      console.log(`\n   ${status.tables_existing.length}/8 tables présentes.`);
      if (status.tables_existing.length < 8) {
        console.log('   → Lancez "npx sm-connector migrate" pour créer les manquantes.');
      }
      break;
    }

    default:
      console.error(`❌ Commande inconnue : ${command}`);
      console.log(HELP);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error('❌ Erreur :', err);
  process.exit(1);
});
