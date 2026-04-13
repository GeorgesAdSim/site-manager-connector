/**
 * <SeoHead /> — Injecte les meta SEO depuis sm_seo_meta dans le <head>
 *
 * Usage :
 *   <SeoHead pageType="machines" pageId="pico" />
 *
 * Si aucune entrée sm_seo_meta n'existe, ne fait rien (le SEO existant reste intact).
 * Props fallback* permettent de définir des valeurs par défaut côté code.
 */

import { useEffect } from 'react';
import { useSmSeo } from './hooks/useSmSeo.js';

interface SeoHeadProps {
  pageType: string;
  pageId: string;
  locale?: string;
  /** Fallback si aucune meta en base */
  fallbackTitle?: string;
  fallbackDescription?: string;
  fallbackCanonical?: string;
  fallbackOgImage?: string;
}

export function SeoHead({
  pageType,
  pageId,
  locale,
  fallbackTitle,
  fallbackDescription,
  fallbackCanonical,
  fallbackOgImage,
}: SeoHeadProps) {
  const { seo, loading } = useSmSeo({ pageType, pageId, locale });

  useEffect(() => {
    if (loading) return;

    const title = seo?.meta_title ?? fallbackTitle;
    const description = seo?.meta_description ?? fallbackDescription;
    const canonical = seo?.canonical ?? fallbackCanonical;
    const ogTitle = seo?.og_title ?? title;
    const ogDescription = seo?.og_description ?? description;
    const ogImage = seo?.og_image ?? fallbackOgImage;
    const noindex = seo?.noindex ?? false;

    // Titre
    if (title) document.title = title;

    // Meta tags
    setMeta('description', description);
    setMeta('robots', noindex ? 'noindex, nofollow' : 'index, follow');

    // Open Graph
    setMetaProperty('og:title', ogTitle);
    setMetaProperty('og:description', ogDescription);
    setMetaProperty('og:image', ogImage);

    // Canonical
    if (canonical) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.appendChild(link);
      }
      link.href = canonical;
    }
  }, [seo, loading, fallbackTitle, fallbackDescription, fallbackCanonical, fallbackOgImage]);

  // Ce composant ne rend rien visuellement
  return null;
}

// ─── Helpers DOM ───────────────────────────────────────────────────

function setMeta(name: string, content: string | null | undefined) {
  if (!content) return;
  let tag = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = name;
    document.head.appendChild(tag);
  }
  tag.content = content;
}

function setMetaProperty(property: string, content: string | null | undefined) {
  if (!content) return;
  let tag = document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('property', property);
    document.head.appendChild(tag);
  }
  tag.content = content;
}
