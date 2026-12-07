import {
  Injector,
  Service,
  computed,
  inject,
  runInInjectionContext,
  untracked,
} from '@angular/core';
import {
  Blog,
  Clinic,
  DoctorProfile,
  Faq,
  Testimonial,
  Treatment,
  TreatmentCategory,
} from '../../../data/models';
import { ClinicRepository } from '../../../data/repositories/clinic.repository';
import { ContentRepository } from '../../../data/repositories/content.repository';
import { DoctorRepository } from '../../../data/repositories/doctor.repository';
import { TreatmentRepository } from '../../../data/repositories/treatment.repository';
import { slugOf } from '../../../data/slug';
import { TransferResource, transferResource } from '../../../data/transfer-resource';
import { DOCTOR_FALLBACKS, resolveSettings } from '../../../data/site-content';

/**
 * Public catalogue for the hero site. Every collection is small, so each one is read
 * once (lazily, on first use), cached for the session and shared by all pages.
 * Detail pages derive from these lists instead of issuing their own queries.
 */
@Service()
export class HeroData {
  private readonly injector = inject(Injector);
  private readonly clinicRepo = inject(ClinicRepository);
  private readonly treatmentRepo = inject(TreatmentRepository);
  private readonly doctorRepo = inject(DoctorRepository);
  private readonly contentRepo = inject(ContentRepository);
  private readonly cache = new Map<string, TransferResource<unknown>>();

  private load<T>(key: string, loader: () => Promise<T>): TransferResource<T> {
    let res = this.cache.get(key) as TransferResource<T> | undefined;
    if (!res) {
      // First use is often inside a computed; resources may not be created in a reactive context.
      res = untracked(() =>
        runInInjectionContext(this.injector, () => transferResource(() => key, loader)),
      );
      this.cache.set(key, res);
    }
    return res;
  }

  clinics = () => this.load<Clinic[]>('hero:clinics', () => this.clinicRepo.listPublished());
  categories = () =>
    this.load<TreatmentCategory[]>('hero:categories', () =>
      this.treatmentRepo.listPublishedCategories(),
    );
  treatments = () =>
    this.load<Treatment[]>('hero:treatments', () =>
      this.treatmentRepo.listAllPublishedTreatments(),
    );
  doctors = () => this.load<DoctorProfile[]>('hero:doctors', () => this.doctorRepo.listPublished());
  faqs = () => this.load<Faq[]>('hero:faqs', () => this.contentRepo.listActiveFaqs());
  blogs = () => this.load<Blog[]>('hero:blogs', () => this.contentRepo.listPublishedBlogs());
  testimonials = () =>
    this.load<Testimonial[]>('hero:testimonials', () =>
      this.contentRepo.listPublishedTestimonials(),
    );

  private readonly settingsRes = this.load('hero:settings', () =>
    this.contentRepo.getSiteSettings().then((s) => s ?? null),
  );
  /** Settings merged over the defaults; always defined. */
  readonly settings = computed(() => resolveSettings(this.settingsRes.value() ?? undefined));

  /** The doctor the home page features: settings, else the first published doctor. */
  readonly featuredDoctor = computed(() => {
    const list = this.doctors().value() ?? [];
    const id = this.settings().featuredDoctorId;
    return list.find((d) => d.id === id) ?? list[0];
  });
}

/** Display helpers shared by doctor cards and the profile page. */
export const doctorBio = (d: DoctorProfile): string | undefined =>
  d.bio ?? DOCTOR_FALLBACKS[d.id]?.bio;
export const doctorLocalPhoto = (d: DoctorProfile) => DOCTOR_FALLBACKS[d.id]?.photo;
export const doctorFocus = (d: DoctorProfile) => DOCTOR_FALLBACKS[d.id]?.focus ?? [];

/** Doctors without an explicit treatment list (legacy data) are treated as offering all. */
export const offersTreatment = (d: DoctorProfile, treatmentId: string): boolean =>
  !d.treatmentIds?.length || d.treatmentIds.includes(treatmentId);

export const findBySlug = <T extends { slug?: string; name: string }>(
  list: T[] | undefined,
  slug: string,
): T | undefined => list?.find((x) => slugOf(x) === slug);
