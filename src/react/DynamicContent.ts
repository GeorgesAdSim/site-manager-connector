/**
 * <DynamicContent /> — Rend du contenu éditable via le MCP
 *
 * Usage pour les globals :
 *   <DynamicContent global="site_config" field="phone" fallback="04 123 45 67" />
 *
 * Usage pour une collection :
 *   <DynamicContent collection="pages" id="about" field="title" fallback="À propos" />
 *
 * Le fallback s'affiche si :
 *   - Le Connector n'est pas initialisé
 *   - La donnée n'existe pas en base
 *   - Le chargement est en cours (pour éviter le flash)
 */

import React, { useState, useEffect } from 'react';
import { SiteManagerConnector } from '../core/connector.js';

interface DynamicContentBaseProps {
  field: string;
  fallback: React.ReactNode;
  /** Tag HTML de rendu (défaut: 'span') */
  as?: keyof React.JSX.IntrinsicElements;
  className?: string;
}

interface DynamicContentGlobalProps extends DynamicContentBaseProps {
  global: string;
  collection?: never;
  id?: never;
}

interface DynamicContentCollectionProps extends DynamicContentBaseProps {
  collection: string;
  id: string;
  global?: never;
}

type DynamicContentProps = DynamicContentGlobalProps | DynamicContentCollectionProps;

export function DynamicContent({
  global,
  collection,
  id,
  field,
  fallback,
  as: Tag = 'span',
  className,
}: DynamicContentProps) {
  const [content, setContent] = useState<React.ReactNode>(fallback);

  useEffect(() => {
    if (!SiteManagerConnector.isInitialized()) return;

    let cancelled = false;
    const supabase = SiteManagerConnector.getSupabase();

    async function fetch() {
      try {
        if (global) {
          // Lecture depuis sm_globals
          const { data } = await supabase
            .from('sm_globals')
            .select('value')
            .eq('key', global)
            .maybeSingle();

          if (!cancelled && data?.value) {
            const val = (data.value as Record<string, unknown>)[field];
            if (val != null) setContent(String(val));
          }
        } else if (collection && id) {
          // Lecture depuis la collection
          const { data } = await supabase
            .from(collection)
            .select(field)
            .eq('id', id)
            .maybeSingle();

          if (!cancelled && data) {
            const val = (data as unknown as Record<string, unknown>)[field];
            if (val != null) setContent(String(val));
          }
        }
      } catch {
        // Silencieux — le fallback reste affiché
      }
    }

    fetch();
    return () => { cancelled = true; };
  }, [global, collection, id, field]);

  return React.createElement(
    Tag,
    {
      className,
      'data-sm-dynamic': global ?? `${collection}:${id}`,
      'data-sm-field': field,
    },
    content
  );
}
