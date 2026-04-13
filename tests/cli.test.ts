/**
 * Tests pour le SQL généré (utilisé par la commande `sm-connector sql`).
 *
 * La CLI elle-même nécessite un process et un vrai Supabase — on se contente
 * ici de valider le SQL qui serait imprimé.
 */

import { describe, it, expect } from 'vitest';
import { generateMigrationSQL } from '../src/migrations/index.js';

describe('generateMigrationSQL (sortie CLI `sql`)', () => {
  const sql = generateMigrationSQL();

  it('retourne une chaîne non vide', () => {
    expect(typeof sql).toBe('string');
    expect(sql.length).toBeGreaterThan(500);
  });

  it('commence par un commentaire de header identifiant le package', () => {
    expect(sql.split('\n')[0]).toContain('@adsim/site-manager-connector');
  });

  it('inclut une section TABLES, INDEX et FUNCTIONS', () => {
    expect(sql).toContain('═══ TABLES ═══');
    expect(sql).toContain('═══ INDEX ═══');
    expect(sql).toContain('═══ FUNCTIONS ═══');
  });

  it('est un SQL syntaxiquement plausible (instructions terminées par ;)', () => {
    const lines = sql.split('\n').filter((l) => l.trim() && !l.trim().startsWith('--'));
    const lastNonEmpty = lines[lines.length - 1]?.trim() ?? '';
    expect(lastNonEmpty.endsWith(';') || lastNonEmpty.endsWith('$$;')).toBe(true);
  });
});
