import { computed, inject } from '@angular/core';
import { HeroData } from '../data/hero-data';

export interface NavItem {
  label: string;
  link: string;
  exact?: boolean;
}

/** Main navigation; Blog and FAQ appear once there is something published. */
export function heroNav() {
  const data = inject(HeroData);
  const blogs = data.blogs();
  const faqs = data.faqs();
  return computed<NavItem[]>(() => [
    { label: 'Treatments', link: '/treatments' },
    { label: 'Doctors', link: '/doctors' },
    { label: 'Clinics', link: '/clinics' },
    ...(blogs.value()?.length ? [{ label: 'Blog', link: '/blog' }] : []),
    ...(faqs.value()?.length ? [{ label: 'FAQ', link: '/faq' }] : []),
  ]);
}
