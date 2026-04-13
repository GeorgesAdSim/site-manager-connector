import { useState, useEffect } from 'react';
import { SiteManagerConnector } from '../../core/connector.js';

interface UseSmGlobalOptions {
  key: string;
  field?: string;
}

export function useSmGlobal<T = unknown>({ key, field }: UseSmGlobalOptions) {
  const [value, setValue] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!SiteManagerConnector.isInitialized()) { setLoading(false); return; }
    let cancelled = false;
    const supabase = SiteManagerConnector.getSupabase();

    async function fetch() {
      try {
        const { data } = await supabase
          .from('sm_globals')
          .select('value')
          .eq('key', key)
          .maybeSingle();

        if (!cancelled && data?.value) {
          const val = field ? (data.value as Record<string, unknown>)[field] : data.value;
          setValue(val as T);
        }
      } finally { if (!cancelled) setLoading(false); }
    }

    fetch();
    return () => { cancelled = true; };
  }, [key, field]);

  return { value, loading };
}
