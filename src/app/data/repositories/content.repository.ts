import { Service, inject } from '@angular/core';
import { collection, doc, orderBy, query, where } from 'firebase/firestore/lite';
import { FIRESTORE_LITE } from '../../core/firebase/firebase.providers';
import { readDoc, readList } from '../firestore-lite';
import { Blog, Faq, SiteSettings, Testimonial } from '../models';
import { slugify } from '../slug';

/** Legacy blogs store `createdDate`; the deployed index is `(status, createdDate desc)`. */
type BlogDoc = Omit<Blog, 'createdAt'> & { createdAt?: Date; createdDate?: Date };

/** FAQs, blogs, testimonials and site settings: read paths for the hero site. */
@Service()
export class ContentRepository {
  private readonly db = inject(FIRESTORE_LITE);

  async listActiveFaqs(): Promise<Faq[]> {
    const faqs = await readList<Faq>(
      query(collection(this.db, 'faqs'), where('active', '==', true)),
    );
    return faqs.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }

  async listPublishedBlogs(): Promise<Blog[]> {
    const docs = await readList<BlogDoc>(
      query(
        collection(this.db, 'blogs'),
        where('status', '==', true),
        orderBy('createdDate', 'desc'),
      ),
    );
    return docs.map(({ createdDate, ...b }) => ({
      ...b,
      slug: b.slug?.trim() || slugify(b.title),
      createdAt: b.createdAt ?? createdDate ?? new Date(0),
    }));
  }

  async findBlogBySlug(slug: string): Promise<Blog | undefined> {
    return (await this.listPublishedBlogs()).find((b) => b.slug === slug);
  }

  listPublishedTestimonials(): Promise<Testimonial[]> {
    return readList<Testimonial>(
      query(collection(this.db, 'testimonials'), where('published', '==', true)),
    );
  }

  getSiteSettings(): Promise<SiteSettings | undefined> {
    return readDoc<SiteSettings>(doc(this.db, 'settings', 'site'));
  }
}
