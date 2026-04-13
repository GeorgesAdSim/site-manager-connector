/**
 * <SchemaInjector /> — Injecte les structured data JSON-LD depuis sm_schema_org
 *
 * Usage :
 *   <SchemaInjector pageType="machines" pageId="pico" />
 *
 * Injecte un <script type="application/ld+json"> par schema trouvé.
 * Si aucun schema en base, ne fait rien.
 */

import { useEffect } from 'react';
import { useSmSchema } from './hooks/useSmSchema.js';

interface SchemaInjectorProps {
  pageType: string;
  pageId: string;
  /** JSON-LD à injecter si rien en base */
  fallbackSchema?: Record<string, unknown>;
}

export function SchemaInjector({ pageType, pageId, fallbackSchema }: SchemaInjectorProps) {
  const { schemas, loading } = useSmSchema({ pageType, pageId });

  useEffect(() => {
    if (loading) return;

    // Nettoyer les scripts injectés précédemment par ce composant
    document.querySelectorAll('script[data-sm-schema]').forEach((el) => el.remove());

    const schemasToInject = schemas.length > 0
      ? schemas.map((s) => s.data)
      : fallbackSchema
        ? [fallbackSchema]
        : [];

    for (const schema of schemasToInject) {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-sm-schema', 'true');
      script.textContent = JSON.stringify(schema);
      document.head.appendChild(script);
    }

    return () => {
      document.querySelectorAll('script[data-sm-schema]').forEach((el) => el.remove());
    };
  }, [schemas, loading, fallbackSchema]);

  return null;
}
