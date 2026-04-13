/**
 * <RelatedLinks /> — Affiche les liens internes approuvés depuis sm_internal_links
 *
 * Usage :
 *   <RelatedLinks sourceType="machines" sourceId="pico" />
 *
 * Affiche uniquement les liens avec approved=true.
 * Rendu par défaut en liste simple, personnalisable via renderItem.
 */

import React from 'react';
import { useSmLinks } from './hooks/useSmLinks.js';
import type { SmInternalLink } from '../types/index.js';

interface RelatedLinksProps {
  sourceType: string;
  sourceId: string;
  /** Limite d'affichage */
  limit?: number;
  /** Titre de la section */
  title?: string;
  /** Fonction pour générer l'URL à partir d'un lien */
  buildUrl: (link: SmInternalLink) => string;
  /** Fonction pour générer le label à partir d'un lien */
  buildLabel?: (link: SmInternalLink) => string;
  /** Rendu personnalisé par item */
  renderItem?: (link: SmInternalLink, url: string) => React.ReactNode;
  /** Classes CSS pour le conteneur */
  className?: string;
}

export function RelatedLinks({
  sourceType,
  sourceId,
  limit = 5,
  title = 'À découvrir aussi',
  buildUrl,
  buildLabel,
  renderItem,
  className,
}: RelatedLinksProps) {
  const { links, loading } = useSmLinks({ sourceType, sourceId });

  if (loading || links.length === 0) return null;

  const displayed = links.slice(0, limit);

  return React.createElement(
    'nav',
    {
      className,
      'aria-label': title,
      'data-sm-related': 'true',
    },
    title && React.createElement('h3', null, title),
    React.createElement(
      'ul',
      null,
      displayed.map((link) => {
        const url = buildUrl(link);
        const label = buildLabel
          ? buildLabel(link)
          : link.anchor_text ?? link.target_id;

        if (renderItem) {
          return React.createElement(
            'li',
            { key: link.id },
            renderItem(link, url)
          );
        }

        return React.createElement(
          'li',
          { key: link.id },
          React.createElement('a', { href: url }, label)
        );
      })
    )
  );
}
