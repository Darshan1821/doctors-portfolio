import { Component, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideBuilding2,
  LucideInbox,
  LucideLeaf,
  LucideMessageSquareText,
  LucideStar,
  LucideStethoscope,
} from '@lucide/angular';
import { AuthStore } from '../../../core/auth/auth.store';
import { AdminData } from '../../../data/admin-data';
import { PortalPage } from '../../../shared/ui/portal-page';

interface Tile {
  label: string;
  value: number | null;
  hint: string;
  link: string;
  icon: 'doctor' | 'inbox' | 'feedback' | 'clinic' | 'leaf' | 'star';
  /** Highlighted when it needs action. */
  urgent?: boolean;
}

/** ADM-2: what needs attention first, then catalogue/content counts. */
@Component({
  selector: 'app-admin-dashboard',
  imports: [
    PortalPage,
    RouterLink,
    LucideStethoscope,
    LucideInbox,
    LucideMessageSquareText,
    LucideBuilding2,
    LucideLeaf,
    LucideStar,
  ],
  template: `
    <app-portal-page [title]="greeting()" description="What needs your attention today.">
      @if (counts.error()) {
        <p class="m-0 rounded-md bg-sand-light p-4" role="alert">
          Some numbers could not be loaded. Check your connection and refresh.
        </p>
      }
      <ul class="tiles" aria-label="Overview">
        @for (t of tiles(); track t.label) {
          <li>
            <a [routerLink]="t.link" class="tile" [class.urgent]="t.urgent">
              <span class="icon" aria-hidden="true">
                @switch (t.icon) {
                  @case ('doctor') {
                    <svg lucideStethoscope [size]="22"></svg>
                  }
                  @case ('inbox') {
                    <svg lucideInbox [size]="22"></svg>
                  }
                  @case ('feedback') {
                    <svg lucideMessageSquareText [size]="22"></svg>
                  }
                  @case ('clinic') {
                    <svg lucideBuilding2 [size]="22"></svg>
                  }
                  @case ('leaf') {
                    <svg lucideLeaf [size]="22"></svg>
                  }
                  @case ('star') {
                    <svg lucideStar [size]="22"></svg>
                  }
                }
              </span>
              <span class="value">{{ t.value ?? '–' }}</span>
              <span class="label">{{ t.label }}</span>
              <span class="hint">{{ t.hint }}</span>
            </a>
          </li>
        }
      </ul>
      <p class="m-0 text-sm text-ink-soft">
        Catalogue and settings changes reach the public website at its next nightly rebuild.
      </p>
    </app-portal-page>
  `,
  styles: `
    .tiles {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .tile {
      display: grid;
      grid-template-columns: auto 1fr;
      grid-template-areas: 'icon value' 'label label' 'hint hint';
      align-items: center;
      align-content: start;
      gap: 0.25rem 0.75rem;
      height: 100%;
      padding: 1.25rem;
      border-radius: var(--app-radius-lg);
      border: 1px solid var(--mat-sys-outline-variant);
      background: #fff;
      color: var(--app-ink);
      text-decoration: none;
      transition:
        border-color var(--app-duration-short),
        box-shadow var(--app-duration-short);
    }
    .tile:hover {
      border-color: var(--app-olive);
      box-shadow: 0 8px 24px -16px rgb(60 70 40 / 0.5);
    }
    .tile:focus-visible {
      outline: 2px solid var(--app-olive-dark);
      outline-offset: 2px;
    }
    .tile.urgent {
      border-color: var(--app-gold);
      background: #fffaf0;
    }
    .icon {
      grid-area: icon;
      display: grid;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 50%;
      background: var(--app-sand-light);
      color: var(--app-olive-dark);
    }
    .value {
      grid-area: value;
      justify-self: end;
      /* Body face: the display serif's old-style 1 and 0 read as I and O. */
      font-size: 2rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      color: var(--app-olive-dark);
    }
    .label {
      grid-area: label;
      font-weight: 700;
    }
    .hint {
      grid-area: hint;
      font-size: 0.875rem;
      color: var(--app-ink-soft);
    }
  `,
})
export class AdminDashboardPage {
  private readonly data = inject(AdminData);
  private readonly auth = inject(AuthStore);

  protected readonly greeting = () => {
    const first = this.auth.user()?.name?.split(' ')[0];
    return first ? `Welcome, ${first}` : 'Dashboard';
  };

  protected readonly counts = resource({
    loader: async () => {
      const d = this.data;
      const settled = await Promise.allSettled([
        d.count('doctorApplications', ['status', '==', 'pending']),
        d.count('queries', ['status', 'in', ['pending', 'in progress']]),
        d.count('appFeedback', ['status', '==', 'new']),
        d.count('clinics', ['status', '==', true]),
        d.count('treatments', ['status', '==', true]),
        d.count('testimonials', ['published', '==', true]),
      ]);
      const v = settled.map((r) => (r.status === 'fulfilled' ? r.value : null));
      if (v.every((x) => x === null)) throw new Error('counts failed');
      return v;
    },
  });

  protected readonly tiles = (): Tile[] => {
    const [apps, queries, feedback, clinics, treatments, testimonials] = this.counts.value() ?? [
      null,
      null,
      null,
      null,
      null,
      null,
    ];
    return [
      {
        label: 'Doctor applications',
        value: apps,
        hint: 'Waiting for review',
        link: '/admin/doctors',
        icon: 'doctor',
        urgent: !!apps,
      },
      {
        label: 'Open enquiries',
        value: queries,
        hint: 'From the website contact forms',
        link: '/admin/inbox',
        icon: 'inbox',
        urgent: !!queries,
      },
      {
        label: 'New app feedback',
        value: feedback,
        hint: 'Suggestions and problems reported',
        link: '/admin/inbox',
        icon: 'feedback',
        urgent: !!feedback,
      },
      {
        label: 'Active clinics',
        value: clinics,
        hint: 'Shown on the website',
        link: '/admin/clinics',
        icon: 'clinic',
      },
      {
        label: 'Active treatments',
        value: treatments,
        hint: 'Across all categories',
        link: '/admin/treatments',
        icon: 'leaf',
      },
      {
        label: 'Published testimonials',
        value: testimonials,
        hint: 'Patient stories on the website',
        link: '/admin/content',
        icon: 'star',
      },
    ];
  };
}
