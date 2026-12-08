import { Component, computed, inject, input, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideCalendarPlus, LucidePrinter } from '@lucide/angular';
import { APP_ENVIRONMENT } from '../../../core/config/app-environment';
import { dayLabel } from '../../../data/booking/booking-ui';
import { valueOf } from '../../../shared/resource-value';
import { RxSheet } from '../../../shared/print/rx-sheet';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { keepOfflineRx, offlineRx } from '../../../data/clinical/offline-rx';
import { PatientStore } from '../data/patient-store';

/** PAT-31/20: one prescription in the clinic's layout, with print and follow-up booking. */
@Component({
  selector: 'app-patient-rx',
  imports: [
    PortalPage,
    MatButtonModule,
    RouterLink,
    RxSheet,
    EmptyState,
    Skeleton,
    LucideArrowLeft,
    LucidePrinter,
    LucideCalendarPlus,
  ],
  template: `
    <app-portal-page title="Prescription" [description]="subtitle()">
      <a matButton routerLink="/patient/records" class="justify-self-start">
        <svg lucideArrowLeft matButtonIcon [size]="16" aria-hidden="true"></svg>Records
      </a>
      @if (rx.isLoading()) {
        <app-skeleton label="Loading prescription" [rows]="6" />
      } @else if (!r()?.layout) {
        <app-empty-state framed tone="error" title="Prescription not found" />
      } @else if (saved()) {
        <p class="note" role="status">
          You seem to be offline. This is the copy saved on this device (your newest prescription).
          Printing and booking need a connection.
        </p>
        <div class="paper" tabindex="0" role="region" aria-label="Prescription sheet">
          <app-rx-sheet [rx]="r()!" [layout]="r()!.layout!" [siteUrl]="siteUrl" />
        </div>
      } @else {
        <div class="flex flex-wrap gap-2">
          <a matButton="filled" [routerLink]="['/patient/print/rx', r()!.id]" target="_blank">
            <svg lucidePrinter matButtonIcon [size]="16" aria-hidden="true"></svg>Print / Save as
            PDF
          </a>
          @if (r()!.content.followUp.date && !r()!.supersededBy) {
            <a
              matButton="outlined"
              routerLink="/patient/book"
              [queryParams]="{ doctor: r()!.doctorId, location: r()!.location }"
            >
              <svg lucideCalendarPlus matButtonIcon [size]="16" aria-hidden="true"></svg>
              Book follow-up ({{ day(r()!.content.followUp.date!) }})
            </a>
          }
        </div>
        <div class="paper" tabindex="0" role="region" aria-label="Prescription sheet">
          <app-rx-sheet [rx]="r()!" [layout]="r()!.layout!" [siteUrl]="siteUrl" />
        </div>
      }
    </app-portal-page>
  `,
  styles: `
    .paper {
      padding: 1.25rem;
      background: #fff;
      border-radius: var(--app-radius-lg);
      box-shadow: var(--app-shadow-1);
      overflow-x: auto;
    }
    .note {
      margin: 0;
      padding: 0.75rem 1rem;
      border-radius: var(--app-radius-md);
      background: color-mix(in srgb, var(--app-gold) 12%, #fff);
    }
    .paper app-rx-sheet {
      min-width: 36rem;
    }
  `,
})
export class PatientRxPage {
  readonly id = input.required<string>();
  private readonly store = inject(PatientStore);
  protected readonly siteUrl = inject(APP_ENVIRONMENT).siteUrl;
  protected readonly day = dayLabel;

  protected readonly rx = resource({
    params: () => this.id(),
    loader: async ({ params }) => {
      const uid = this.store.uid();
      try {
        const rx = await this.store.prescription(params);
        keepOfflineRx(uid, rx);
        return { rx, saved: false };
      } catch {
        // Offline (or no access): the copy kept on this device, if it is this one.
        const copy = offlineRx(uid);
        return copy?.id === params ? { rx: copy, saved: true } : undefined;
      }
    },
  });
  protected readonly r = computed(() => valueOf(this.rx)?.rx);
  protected readonly saved = computed(() => valueOf(this.rx)?.saved ?? false);
  protected readonly subtitle = computed(() => {
    const r = this.r();
    return r ? `${r.doctorName} · ${dayLabel(r.date, { year: 'numeric' })}` : '';
  });
}
