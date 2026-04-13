import { useState, useEffect } from 'react';
import { SiteManagerConnector } from '../../core/connector.js';
import type { SmSeoMeta } from '../../types/index.js';

interface UseSmSeoOptions {
  pageType: string;
  pageId: string;
  locale?: string;
}

interface UseSmSeoResult {
  seo: SmSeoMeta | null;
  loading: boolean;
  error: Error | null;
}

/**
 * Charge les meta SEO depuis sm_seo_meta pour un document donné.
 * Retourne null si aucune entrée n'existe (le composant parent peut utiliser un fallback).
 */
export function useSmSeo({ pageType, pageId, locale }: UseSmSeoOptions): UseSmSeoResult {
  const [seo, setSeo] = useState<SmSeoMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!SiteManagerConnector.isInitialized()) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const supabase = SiteManagerConnector.getSupabase();
    const config = SiteManagerConnector.getConfig();
    const resolvedLocale = locale ?? config.defaultLocale ?? 'fr';

    async function fetchSeo() {
      try {
        const { data, error: dbError } = await supabase
          .from('sm_seo_meta')
          .select('*')
          .eq('page_type', pageType)
          .eq('page_id', pageId)
          .eq('locale', resolvedLocale)
          .maybeSingle();

        if (!cancelled) {
          if (dbError) throw dbError;
          setSeo(data as SmSeoMeta | null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchSeo();
    return () => { cancelled = true; };
  }, [pageType, pageId, locale]);

  return { seo, loading, error };
}
