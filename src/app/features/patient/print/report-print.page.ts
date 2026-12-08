import { Component, DestroyRef, computed, inject, input, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { valueOf } from '../../../shared/resource-value';
import { PrintPage } from '../../../shared/print/print-page';
import { EmptyState } from '../../../shared/ui/empty-state';
import { formatDateTime } from '../../../shared/ui/format';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { PatientStore } from '../data/patient-store';

/**
 * PAT-32: a report with a cover sheet. Images print on the page after the cover;
 * a PDF opens in its own tab to print, since browsers can't print it inline.
 */
@Component({
  selector: 'app-report-print',
  imports: [PrintPage, EmptyState, Skeleton, MatButtonModule, RouterLink],
  template: `
    @if (data.isLoading()) {
      <div class="p-6"><app-skeleton label="Loading report" [rows]="6" /></div>
    } @else if (!v()) {
      <div class="p-6">
        <app-empty-state framed tone="error" title="Report not found">
          <a matButton="outlined" routerLink="/patient/records">Records</a>
        </app-empty-state>
      </div>
    } @else {
      <app-print-page>
        <a toolbar matButton routerLink="/patient/records">Back</a>
        @if (!v()!.image) {
          <button toolbar matButton="outlined" type="button" (click)="openPdf()">
            Open the PDF to print it
          </button>
        }
        <div class="cover">
          <p class="eyebrow">Medical report</p>
          <h1>{{ v()!.report.title || v()!.report.name }}</h1>
          <dl>
            <dt>Patient</dt>
            <dd>{{ name() }}</dd>
            <dt>Added</dt>
            <dd>{{ when(v()!.report.createdAt) }}</dd>
            <dt>From</dt>
            <dd>{{ v()!.report.uploadedBy === 'doctor' ? 'Treating doctor' : 'Patient' }}</dd>
            <dt>File</dt>
            <dd>{{ v()!.report.name }}</dd>
          </dl>
          @if (!v()!.image) {
            <p class="note no-print">
              This report is a PDF. Print this cover, then open the PDF and print it from there.
            </p>
          }
        </div>
        @if (v()!.image; as src) {
          <img class="scan" [src]="src" [alt]="v()!.report.title || 'Report'" />
        }
      </app-print-page>
    }
  `,
  styles: `
    .cover {
      display: grid;
      gap: 1rem;
      color: #1d1d1b;
    }
    .eyebrow {
      margin: 0;
      font-size: 0.8rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--app-olive-dark);
    }
    h1 {
      margin: 0;
      font-family: var(--app-font-display), serif;
      font-size: 2rem;
      border-bottom: 2pt solid var(--app-olive);
      padding-bottom: 0.5rem;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.5rem 1.25rem;
      margin: 0;
    }
    dt {
      color: #555;
    }
    dd {
      margin: 0;
    }
    .note {
      margin: 0;
      color: #555;
    }
    .scan {
      display: block;
      max-width: 100%;
      margin-top: 1.5rem;
      break-before: page;
    }
  `,
})
export class ReportPrintPage {
  readonly id = input.required<string>();
  private readonly store = inject(PatientStore);
  private readonly toast = inject(Toast);
  protected readonly when = formatDateTime;
  private readonly urls: string[] = [];

  protected readonly data = resource({
    params: () => this.id(),
    loader: async ({ params }) => {
      const report = await this.store.report(params).catch(() => undefined);
      if (!report) return null;
      let image: string | null = null;
      if (report.type.startsWith('image/')) {
        image = URL.createObjectURL(await this.store.openFile(report.fileId));
        this.urls.push(image);
      }
      return { report, image };
    },
  });
  protected readonly v = computed(() => valueOf(this.data) ?? null);
  protected readonly name = computed(() => valueOf(this.store.profile)?.name ?? '');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.urls.forEach((u) => URL.revokeObjectURL(u)));
  }

  protected async openPdf(): Promise<void> {
    const r = this.v()?.report;
    if (!r) return;
    const win = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await this.store.openFile(r.fileId));
      if (win) {
        win.opener = null;
        win.location.href = url;
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      win?.close();
      this.toast.error(err, 'The report could not be opened.');
    }
  }
}
