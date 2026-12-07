import { DOCUMENT, Service, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { APP_ENVIRONMENT } from '../../core/config/app-environment';

export const SITE_NAME = 'Dr. Shreya Patel · Ayurveda';

export interface PageMeta {
  /** Page title without the site suffix. */
  title: string;
  description: string;
  /** Path from the site root, e.g. `/treatments/panchakarma`. */
  path: string;
  /** Absolute URL or a path under the site root. */
  image?: string;
  type?: 'website' | 'article' | 'profile';
  /** schema.org objects (PRD HERO-10). */
  jsonLd?: object | object[];
  noindex?: boolean;
}

/**
 * Title, description, canonical, Open Graph/Twitter tags and JSON-LD for one page.
 * Runs during prerender, so crawlers get it without executing JavaScript.
 */
@Service()
export class Seo {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly doc = inject(DOCUMENT);
  private readonly siteUrl = inject(APP_ENVIRONMENT).siteUrl;

  absolute(pathOrUrl: string): string {
    return /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${this.siteUrl}${pathOrUrl}`;
  }

  set(page: PageMeta): void {
    const fullTitle = page.path === '/' ? page.title : `${page.title} | ${SITE_NAME}`;
    const url = this.absolute(page.path);
    const image = this.absolute(page.image ?? '/images/home-bg-1600.webp');

    this.title.setTitle(fullTitle);
    const tags: [attr: 'name' | 'property', key: string, content: string][] = [
      ['name', 'description', page.description],
      ['name', 'robots', page.noindex ? 'noindex, nofollow' : 'index, follow'],
      ['property', 'og:title', fullTitle],
      ['property', 'og:description', page.description],
      ['property', 'og:type', page.type ?? 'website'],
      ['property', 'og:url', url],
      ['property', 'og:image', image],
      ['property', 'og:site_name', SITE_NAME],
      ['property', 'og:locale', 'en_IN'],
      ['name', 'twitter:card', 'summary_large_image'],
      ['name', 'twitter:title', fullTitle],
      ['name', 'twitter:description', page.description],
      ['name', 'twitter:image', image],
    ];
    for (const [attr, key, content] of tags) {
      this.meta.updateTag({ [attr]: key, content }, `${attr}="${key}"`);
    }
    this.setCanonical(url);
    this.setJsonLd(page.jsonLd);
  }

  private setCanonical(url: string): void {
    let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.rel = 'canonical';
      this.doc.head.appendChild(link);
    }
    link.href = url;
  }

  private setJsonLd(data: object | object[] | undefined): void {
    this.doc.head.querySelector('script#app-jsonld')?.remove();
    if (!data) return;
    const script = this.doc.createElement('script');
    script.id = 'app-jsonld';
    script.type = 'application/ld+json';
    const graph = Array.isArray(data)
      ? { '@context': 'https://schema.org', '@graph': data }
      : { '@context': 'https://schema.org', ...data };
    // Escape "<" so content can never close the script element.
    script.textContent = JSON.stringify(graph).replace(/</g, '\\u003c');
    this.doc.head.appendChild(script);
  }
}
