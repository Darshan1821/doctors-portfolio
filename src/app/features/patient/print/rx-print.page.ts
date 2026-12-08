import { Component, computed, inject, input, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { APP_ENVIRONMENT } from '../../../core/config/app-environment';
import { valueOf } from '../../../shared/resource-value';
import { PrintPage } from '../../../shared/print/print-page';
import { RxSheet } from '../../../shared/print/rx-sheet';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { PatientStore } from '../data/patient-store';

/** PAT-32: the prescription alone on the page, in the layout it was issued with. */
@Component({
  selector: 'app-patient-rx-print',
  imports: [PrintPage, RxSheet, EmptyState, Skeleton, MatButtonModule, RouterLink],
  template: `
    @if (rx.isLoading()) {
      <div class="p-6"><app-skeleton label="Loading prescription" [rows]="8" /></div>
    } @else if (!r()?.layout) {
      <div class="p-6">
        <app-empty-state framed tone="error" title="Prescription not found">
          <a matButton="outlined" routerLink="/patient/records">Records</a>
        </app-empty-state>
      </div>
    } @else {
      <app-print-page [paper]="r()!.layout!.paper" [marginMm]="r()!.layout!.marginMm">
        <a toolbar matButton [routerLink]="['/patient/records/rx', r()!.id]">Back</a>
        <app-rx-sheet [rx]="r()!" [layout]="r()!.layout!" [siteUrl]="siteUrl" />
      </app-print-page>
    }
  `,
})
export class PatientRxPrintPage {
  readonly id = input.required<string>();
  private readonly store = inject(PatientStore);
  protected readonly siteUrl = inject(APP_ENVIRONMENT).siteUrl;
  protected readonly rx = resource({
    params: () => this.id(),
    loader: ({ params }) => this.store.prescription(params).catch(() => undefined),
  });
  protected readonly r = computed(() => valueOf(this.rx));
}
