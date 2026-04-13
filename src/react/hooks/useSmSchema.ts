import { useState, useEffect } from 'react';
import { SiteManagerConnector } from '../../core/connector.js';
import type { SmSchemaOrg } from '../../types/index.js';

interface UseSmSchemaOptions {
  pageType: string;
  pageId: string;
}

export function useSmSchema({ pageType, pageId }: UseSmSchemaOptions) {
  const [schemas, setSchemas] = useState<SmSchemaOrg[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!SiteManagerConnector.isInitialized()) { setLoading(false); return; }
    let cancelled = false;
    const supabase = SiteManagerConnector.getSupabase();

    async function fetch() {
      try {
        const { data } = await supabase
          .from('sm_schema_org')
          .select('*')
          .eq('page_type', pageType)
          .eq('page_id', pageId);
        if (!cancelled) setSchemas((data as SmSchemaOrg[]) ?? []);
      } finally { if (!cancelled) setLoading(false); }
    }

    fetch();
    return () => { cancelled = true; };
  }, [pageType, pageId]);

  return { schemas, loading };
}
