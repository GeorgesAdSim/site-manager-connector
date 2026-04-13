import { useState, useEffect } from 'react';
import { SiteManagerConnector } from '../../core/connector.js';
import type { SmInternalLink } from '../../types/index.js';

interface UseSmLinksOptions {
  sourceType: string;
  sourceId: string;
  onlyApproved?: boolean;
}

export function useSmLinks({ sourceType, sourceId, onlyApproved = true }: UseSmLinksOptions) {
  const [links, setLinks] = useState<SmInternalLink[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!SiteManagerConnector.isInitialized()) { setLoading(false); return; }
    let cancelled = false;
    const supabase = SiteManagerConnector.getSupabase();

    async function fetch() {
      try {
        let query = supabase
          .from('sm_internal_links')
          .select('*')
          .eq('source_type', sourceType)
          .eq('source_id', sourceId)
          .order('relevance_score', { ascending: false });

        if (onlyApproved) query = query.eq('approved', true);

        const { data } = await query;
        if (!cancelled) setLinks((data as SmInternalLink[]) ?? []);
      } finally { if (!cancelled) setLoading(false); }
    }

    fetch();
    return () => { cancelled = true; };
  }, [sourceType, sourceId, onlyApproved]);

  return { links, loading };
}
