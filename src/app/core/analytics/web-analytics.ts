import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject, provideAppInitializer } from '@angular/core';

/**
 * Cloudflare Web Analytics (free, no cookies, no personal data, so no consent
 * banner): page views, referrers, countries, devices and Core Web Vitals.
 *
 * Only for visits that start on a public page, and only that first page load
 * (`spa: false`): the beacon never sees an address inside the patient, doctor or
 * admin areas, even when a visitor signs in afterwards.
 */
export const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
const PRIVATE_AREAS = /^\/(patient|doctor|admin)(\/|$)/;

export function isPublicPath(path: string): boolean {
  return !PRIVATE_AREAS.test(path);
}

/** Adds the beacon script to `doc` when there is a token and the page is public. */
export function addBeacon(
  doc: Document,
  token: string | undefined,
  path = doc.location.pathname,
): boolean {
  if (!token || !isPublicPath(path)) return false;
  if (doc.querySelector(`script[src="${BEACON_SRC}"]`)) return false;
  const script = doc.createElement('script');
  script.type = 'module'; // as in Cloudflare's snippet (deferred by default)
  script.src = BEACON_SRC;
  script.setAttribute('data-cf-beacon', JSON.stringify({ token, spa: false }));
  doc.body.appendChild(script);
  return true;
}

export function provideWebAnalytics(token: string | undefined) {
  return provideAppInitializer(() => {
    if (!token || !isPlatformBrowser(inject(PLATFORM_ID))) return;
    addBeacon(inject(DOCUMENT), token);
  });
}
