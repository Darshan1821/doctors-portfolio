import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DoctorProfile, doctorDisplayName, doctorSlug } from '../../../data/models';
import { cloudinaryUrl } from '../../../shared/media/cloudinary';
import { ResponsiveImage } from '../../../shared/ui/responsive-image';
import { doctorLocalPhoto } from '../data/hero-data';

@Component({
  selector: 'app-doctor-card',
  imports: [RouterLink, ResponsiveImage],
  template: `
    <a
      [routerLink]="['/doctors', slug()]"
      class="group flex h-full flex-col overflow-hidden rounded-lg bg-white text-ink no-underline shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-soft-lg"
    >
      <div class="aspect-[4/5] overflow-hidden bg-sand-light">
        @if (localPhoto(); as photo) {
          <app-image
            [name]="photo"
            [alt]="''"
            sizes="(min-width: 768px) 320px, 90vw"
            class="h-full w-full [--app-image-fit:cover] transition duration-500 group-hover:scale-[1.03]"
          />
        } @else if (doctor().photoUrl) {
          <img
            [src]="photo()"
            alt=""
            width="400"
            height="500"
            loading="lazy"
            class="h-full w-full object-cover"
          />
        } @else {
          <span
            class="grid h-full place-items-center font-display text-6xl text-olive"
            aria-hidden="true"
          >
            {{ initials() }}
          </span>
        }
      </div>
      <div class="grid gap-1 p-5">
        @if (headingLevel() === 2) {
          <h2 class="m-0 text-2xl">{{ name() }}</h2>
        } @else {
          <h3 class="m-0 text-2xl">{{ name() }}</h3>
        }
        @if (doctor().designation) {
          <p class="m-0 text-sm text-ink-soft">{{ doctor().designation }}</p>
        }
        @if (doctor().experienceYears) {
          <p class="m-0 text-sm font-bold text-gold-text">
            {{ doctor().experienceYears }}+ years experience
          </p>
        }
      </div>
    </a>
  `,
  host: { class: 'block h-full' },
})
export class DoctorCard {
  readonly doctor = input.required<DoctorProfile>();
  /** 2 when the card sits directly under the page h1 (e.g. /doctors). */
  readonly headingLevel = input<2 | 3>(3);
  protected readonly name = computed(() => doctorDisplayName(this.doctor()));
  protected readonly slug = computed(() => doctorSlug(this.doctor()));
  protected readonly localPhoto = computed(() => doctorLocalPhoto(this.doctor()));
  protected readonly photo = computed(() => cloudinaryUrl(this.doctor().photoUrl, 480));
  protected readonly initials = computed(
    () => `${this.doctor().firstName[0] ?? ''}${this.doctor().lastName[0] ?? ''}`,
  );
}
