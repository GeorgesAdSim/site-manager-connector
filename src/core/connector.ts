/**
 * SiteManagerConnector — Point d'entrée principal
 *
 * Trois lignes pour connecter n'importe quel site React/Vite au MCP :
 *
 *   import { SiteManagerConnector } from '@adsim/site-manager-connector';
 *   SiteManagerConnector.init({
 *     supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
 *     supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
 *     siteId: 'mon-site'
 *   });
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ConnectorConfig, ContentContract, MigrationStatus, DiscoveryResult } from '../types/index.js';
import { runMigrations, checkMigrationStatus } from '../migrations/index.js';
import { discoverSchema } from './discovery.js';

/** État interne du Connector */
interface ConnectorState {
  config: ConnectorConfig;
  supabase: SupabaseClient;
  contentContract: ContentContract | null;
  migrated: boolean;
  initialized: boolean;
}

let state: ConnectorState | null = null;

export const SiteManagerConnector = {
  /**
   * Initialise le Connector.
   * Auto-migrate les tables sm_* si autoMigrate est true (défaut).
   * Auto-discover le Content Contract si autoDiscover est true (défaut).
   */
  async init(config: ConnectorConfig): Promise<void> {
    if (state?.initialized) {
      if (config.debug) console.log('[SM Connector] Déjà initialisé, skip.');
      return;
    }

    const resolvedConfig: ConnectorConfig = {
      defaultLocale: 'fr',
      autoMigrate: true,
      autoDiscover: true,
      debug: false,
      ...config,
    };

    const supabase = createClient(resolvedConfig.supabaseUrl, resolvedConfig.supabaseKey);

    state = {
      config: resolvedConfig,
      supabase,
      contentContract: null,
      migrated: false,
      initialized: false,
    };

    // Étape 1 : vérifier/exécuter les migrations
    if (resolvedConfig.autoMigrate) {
      try {
        const status = await checkMigrationStatus(supabase);
        if (status.tables_created.length < 8) {
          if (resolvedConfig.debug) console.log('[SM Connector] Tables manquantes, migration en cours...');
          await runMigrations(supabase, resolvedConfig.debug);
        }
        state.migrated = true;
      } catch (error) {
        console.warn('[SM Connector] Migration échouée — les composants fonctionneront en mode fallback.', error);
      }
    }

    // Étape 2 : charger ou générer le Content Contract
    if (resolvedConfig.autoDiscover) {
      try {
        state.contentContract = await loadOrDiscoverContract(supabase, resolvedConfig);
      } catch (error) {
        if (resolvedConfig.debug) console.warn('[SM Connector] Discovery échoué.', error);
      }
    }

    state.initialized = true;

    if (resolvedConfig.debug) {
      console.log('[SM Connector] Initialisé.', {
        siteId: resolvedConfig.siteId,
        migrated: state.migrated,
        collections: state.contentContract
          ? Object.keys(state.contentContract.collections).length
          : 0,
      });
    }
  },

  /** Retourne le client Supabase configuré */
  getSupabase(): SupabaseClient {
    assertInitialized();
    return state!.supabase;
  },

  /** Retourne la config */
  getConfig(): ConnectorConfig {
    assertInitialized();
    return state!.config;
  },

  /** Retourne le Content Contract (null si pas encore découvert) */
  getContentContract(): ContentContract | null {
    return state?.contentContract ?? null;
  },

  /** Force la migration manuelle des tables sm_* */
  async migrate(): Promise<MigrationStatus> {
    assertInitialized();
    return runMigrations(state!.supabase, state!.config.debug);
  },

  /** Force le discovery du schema Supabase */
  async discover(): Promise<DiscoveryResult> {
    assertInitialized();
    const result = await discoverSchema(state!.supabase, state!.config);
    state!.contentContract = result.content_contract;
    return result;
  },

  /** Vérifie si le Connector est initialisé */
  isInitialized(): boolean {
    return state?.initialized ?? false;
  },

  /** Reset pour tests */
  _reset(): void {
    state = null;
  },
};

// ─── Helpers internes ──────────────────────────────────────────────

function assertInitialized(): void {
  if (!state?.initialized) {
    throw new Error(
      '[SM Connector] Non initialisé. Appelez SiteManagerConnector.init() d\'abord.'
    );
  }
}

/**
 * Charge le Content Contract depuis sm_globals, ou le génère via discovery.
 */
async function loadOrDiscoverContract(
  supabase: SupabaseClient,
  config: ConnectorConfig
): Promise<ContentContract | null> {
  // D'abord essayer de charger depuis sm_globals
  const { data } = await supabase
    .from('sm_globals')
    .select('value')
    .eq('key', '_content_contract')
    .maybeSingle();

  if (data?.value) {
    if (config.debug) console.log('[SM Connector] Content Contract chargé depuis sm_globals.');
    return data.value as ContentContract;
  }

  // Sinon, lancer le discovery
  if (config.debug) console.log('[SM Connector] Pas de Content Contract en base, discovery...');
  const result = await discoverSchema(supabase, config);
  return result.content_contract;
}
