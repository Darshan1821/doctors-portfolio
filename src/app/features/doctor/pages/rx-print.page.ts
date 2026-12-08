import { Component, computed, inject, input, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { APP_ENVIRONMENT } from '../../../core/config/app-environment';
import { valueOf } from '../../../shared/resource-value';
import { PrintPage } from '../../../shared/print/print-page';
import { RxSheet } from '../../../shared/print/rx-sheet';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { DoctorPrescriptions } from '../data/prescriptions';

/** PAT-32/DOC-25: a prescription alone on the page (no portal chrome), ready to print. */
@Component({
  selector: 'app-doctor-rx-print',
  imports: [PrintPage, RxSheet, EmptyState, Skeleton, MatButtonModule, RouterLink],
  template: `
    @if (data.isLoading()) {
      <div class="p-6"><app-skeleton label="Loading prescription" [rows]="8" /></div>
    } @else if (!view()) {
      <div class="p-6">
        <app-empty-state framed tone="error" title="Prescription not found">
          <a matButton="outlined" routerLink="/doctor/patients">Patients</a>
        </app-empty-state>
      </div>
    } @else {
      <app-print-page [paper]="view()!.layout.paper" [marginMm]="view()!.layout.marginMm">
        <a toolbar matButton [routerLink]="['/doctor/rx', view()!.rx.id]">Back</a>
        <app-rx-sheet [rx]="view()!.rx" [layout]="view()!.layout" [siteUrl]="siteUrl" />
      </app-print-page>
    }
  `,
})
export class DoctorRxPrintPage {
  readonly id = input.required<string>();
  private readonly rxs = inject(DoctorPrescriptions);
  protected readonly siteUrl = inject(APP_ENVIRONMENT).siteUrl;

  protected readonly data = resource({
    params: () => this.id(),
    loader: async ({ params }) => {
      const rx = await this.rxs.get(params);
      if (!rx) return null;
      // Issued: the letterhead it was issued with. Draft: the current one (watermarked).
      const layout = rx.layout ?? (await this.rxs.template(rx.location)).template;
      return { rx, layout };
    },
  });
  protected readonly view = computed(() => valueOf(this.data) ?? null);
}
