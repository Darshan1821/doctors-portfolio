import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { LucideFileText, LucidePrinter, LucideUpload } from '@lucide/angular';
import { dayLabel, slotLabel } from '../../../data/booking/booking-ui';
import { Appointment } from '../../../data/booking/types';
import { Prescription } from '../../../data/clinical/rx';
import { MAX_REPORT_BYTES, REPORT_TYPES, Report } from '../../../data/clinical/types';
import { injectOnline } from '../../../shared/online';
import { valueOf } from '../../../shared/resource-value';
import { EmptyState } from '../../../shared/ui/empty-state';
import { formatDateTime } from '../../../shared/ui/format';
import { Pill } from '../../../shared/ui/pill';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { keepOfflineRx, offlineRx } from '../../../data/clinical/offline-rx';
import { PatientStore } from '../data/patient-store';

/** PAT-30…33: prescriptions, reports and payment receipts in one place. */
@Component({
  selector: 'app-patient-records',
  imports: [
    PortalPage,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatTabsModule,
    RouterLink,
    EmptyState,
    Pill,
    Skeleton,
    LucideFileText,
    LucidePrinter,
    LucideUpload,
  ],
  template: `
    <app-portal-page
      title="Records"
      description="Your prescriptions, reports and receipts. Open any of them to view or print."
    >
      <mat-tab-group
        mat-stretch-tabs="false"
        animationDuration="150ms"
        (selectedIndexChange)="openTab($event)"
      >
        <mat-tab label="Prescriptions">
          <div class="tab">
            @if (saved(); as s) {
              <div class="offline" role="status">
                <p class="m-0">
                  You seem to be offline. Your newest prescription is saved on this device.
                </p>
                <a matButton="filled" [routerLink]="['/patient/records/rx', s.id]">
                  Open it ({{ s.doctorName }}, {{ day(s.date) }})
                </a>
              </div>
            }
            @if (rx.isLoading() && !rx.hasValue()) {
              <app-skeleton label="Loading prescriptions" [rows]="3" />
            } @else if (rx.error()) {
              <app-empty-state framed tone="error" title="Prescriptions could not be loaded">
                <button matButton="outlined" type="button" (click)="rx.reload()">Retry</button>
              </app-empty-state>
            } @else if (!rxRows().length && online()) {
              <app-empty-state
                framed
                title="No prescriptions yet"
                message="When your doctor issues a prescription it appears here, ready to print."
              />
            } @else {
              <ul class="rows" aria-label="Prescriptions">
                @for (x of rxRows(); track x.id) {
                  <li>
                    <a class="row" [routerLink]="['/patient/records/rx', x.id]">
                      <svg
                        lucideFileText
                        [size]="22"
                        aria-hidden="true"
                        class="flex-none text-olive"
                      ></svg>
                      <span class="grid min-w-0 flex-1">
                        <span class="font-semibold">{{ x.doctorName }}{{ store.forLabel(x) }}</span>
                        <span class="text-sm text-ink-soft">
                          {{ day(x.date) }} · {{ x.locationName }} ·
                          {{ x.content.medicines.length }}
                          {{ x.content.medicines.length === 1 ? 'medicine' : 'medicines' }}
                        </span>
                      </span>
                      @if (x.supersededBy) {
                        <app-pill tone="muted">Replaced</app-pill>
                      } @else if (x.version > 1) {
                        <app-pill tone="info">Updated</app-pill>
                      }
                    </a>
                  </li>
                }
              </ul>
            }
          </div>
        </mat-tab>

        <mat-tab label="Reports">
          <div class="tab">
            <form class="upload" (submit)="upload($event)" novalidate>
              <mat-form-field subscriptSizing="dynamic" class="grow">
                <mat-label>Add your own report: title</mat-label>
                <input
                  matInput
                  name="title"
                  [(ngModel)]="title"
                  maxlength="100"
                  placeholder="e.g. Thyroid test, Jan 2026"
                />
              </mat-form-field>
              <input
                #file
                type="file"
                class="sr-only"
                [accept]="accept"
                (change)="pick($any($event.target).files?.[0])"
                aria-label="Report file"
              />
              <button matButton="outlined" type="button" (click)="file.click()">
                <svg lucideFileText matButtonIcon [size]="16" aria-hidden="true"></svg>
                {{ picked()?.name ?? 'Choose file' }}
              </button>
              <button matButton="filled" type="submit" [disabled]="!picked() || uploading()">
                <svg lucideUpload matButtonIcon [size]="16" aria-hidden="true"></svg>
                {{ uploading() ? 'Uploading…' : 'Upload' }}
              </button>
            </form>
            <p class="m-0 text-sm text-ink-soft">
              PDF or photo, up to 10 MB. Only you and the doctors treating you can see it.
            </p>
            @if (reports.isLoading() && !reports.hasValue()) {
              <app-skeleton label="Loading reports" [rows]="2" />
            } @else if (reports.error()) {
              <app-empty-state tone="error" title="Reports could not be loaded">
                <button matButton="outlined" type="button" (click)="reports.reload()">Retry</button>
              </app-empty-state>
            } @else if (!reportRows().length) {
              <app-empty-state framed title="No reports yet" />
            } @else {
              <ul class="rows" aria-label="Reports">
                @for (r of reportRows(); track r.id) {
                  <li class="row">
                    <svg
                      lucideFileText
                      [size]="22"
                      aria-hidden="true"
                      class="flex-none text-olive"
                    ></svg>
                    <span class="grid min-w-0 flex-1">
                      <span class="truncate font-semibold">{{ r.title || r.name }}</span>
                      <span class="text-sm text-ink-soft">
                        {{ when(r.createdAt) }} ·
                        {{ r.uploadedBy === 'doctor' ? 'from your doctor' : 'uploaded by you' }}
                      </span>
                    </span>
                    <button matButton type="button" (click)="open(r)">Open</button>
                    <a
                      matIconButton
                      [routerLink]="['/patient/print/report', r.id]"
                      target="_blank"
                      [attr.aria-label]="'Print ' + (r.title || r.name)"
                    >
                      <svg lucidePrinter [size]="18" aria-hidden="true"></svg>
                    </a>
                  </li>
                }
              </ul>
            }
          </div>
        </mat-tab>

        <mat-tab label="Receipts">
          <div class="tab">
            @if (!receipts().length) {
              <app-empty-state
                framed
                title="No receipts yet"
                message="Receipts appear here for appointments paid by UPI once the doctor confirms the payment."
              />
            } @else {
              <ul class="rows" aria-label="Receipts">
                @for (a of receipts(); track a.id) {
                  <li>
                    <a class="row" [routerLink]="['/patient/print/receipt', a.id]" target="_blank">
                      <span class="grid min-w-0 flex-1">
                        <span class="font-semibold"
                          >₹{{ a.payment.amount }} · {{ a.doctorName }}</span
                        >
                        <span class="text-sm text-ink-soft"
                          >{{ slot(a) }} · {{ a.locationName }}</span
                        >
                      </span>
                      <svg lucidePrinter [size]="18" aria-hidden="true"></svg>
                    </a>
                  </li>
                }
              </ul>
            }
          </div>
        </mat-tab>
      </mat-tab-group>
    </app-portal-page>
  `,
  styles: `
    .tab {
      display: grid;
      gap: 1rem;
      padding-top: 1rem;
    }
    .offline {
      display: grid;
      gap: 0.75rem;
      justify-items: start;
      padding: 1rem 1.25rem;
      border-radius: var(--app-radius-md);
      background: color-mix(in srgb, var(--app-gold) 12%, #fff);
    }
    .rows {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      overflow: hidden;
    }
    .rows li + li {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 4rem;
      padding: 0.625rem 1rem 0.625rem 1.25rem;
      color: var(--app-ink);
      text-decoration: none;
    }
    a.row:hover {
      background: color-mix(in srgb, var(--app-olive) 6%, transparent);
    }
    a.row:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: -2px;
    }
    .upload {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .upload .grow {
      flex: 1 1 16rem;
    }
  `,
})
export class PatientRecordsPage {
  protected readonly store = inject(PatientStore);
  private readonly toast = inject(Toast);
  protected readonly day = dayLabel;
  protected readonly slot = slotLabel;
  protected readonly when = formatDateTime;
  protected readonly accept = REPORT_TYPES.join(',');

  /** Tabs load on first open. */
  private readonly seen = signal(new Set<number>([0]));
  protected openTab(i: number): void {
    if (!this.seen().has(i)) this.seen.update((s) => new Set(s).add(i));
  }

  protected readonly rx = resource({
    params: () => this.store.uid() || undefined,
    loader: async () => {
      const rows = await this.store.prescriptions();
      // Newest first: keep the newest current one for offline use (PWA).
      keepOfflineRx(
        this.store.uid(),
        rows.find((r) => !r.supersededBy),
      );
      return rows;
    },
  });
  protected readonly online = injectOnline();
  /** Offline (or the list failed): the copy kept on this device, if any. */
  protected readonly saved = computed(() =>
    !this.online() || this.rx.error() ? offlineRx(this.store.uid()) : null,
  );
  protected readonly rxRows = computed<Prescription[]>(() => valueOf(this.rx) ?? []);

  protected readonly reports = resource({
    params: () => (this.store.uid() && this.seen().has(1) ? this.store.uid() : undefined),
    loader: () => this.store.reports(),
  });
  protected readonly reportRows = computed<Report[]>(() => valueOf(this.reports) ?? []);

  /** From the appointments already loaded for the area (no extra read). */
  protected readonly receipts = computed<Appointment[]>(() =>
    (valueOf(this.store.appointments) ?? [])
      .filter((a) => a.payment.mode === 'upi' && a.payment.verifiedAt && a.payment.amount > 0)
      .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime()),
  );

  protected title = '';
  protected readonly picked = signal<File | null>(null);
  protected readonly uploading = signal(false);

  protected pick(file: File | undefined): void {
    if (!file) return;
    if (!REPORT_TYPES.includes(file.type))
      return this.toast.error(null, 'Choose a PDF, JPEG, PNG or WebP file.');
    if (file.size > MAX_REPORT_BYTES)
      return this.toast.error(null, 'Files must be 10 MB or smaller.');
    this.picked.set(file);
    if (!this.title.trim()) this.title = file.name.replace(/\.[^.]+$/, '');
  }

  protected async upload(event: Event): Promise<void> {
    event.preventDefault();
    const file = this.picked();
    if (!file) return;
    if (!this.store.hasProfile())
      return this.toast.error(null, 'Add your details first (My details), then upload.');
    this.uploading.set(true);
    try {
      await this.store.uploadReport(file, this.title.trim());
      this.toast.ok('Uploaded. Your doctors can see it now.');
      this.picked.set(null);
      this.title = '';
      this.reports.reload();
    } catch (err) {
      this.toast.error(err, 'Upload failed. Please try again.');
    } finally {
      this.uploading.set(false);
    }
  }

  protected async open(r: Report): Promise<void> {
    // Open the tab inside the click so pop-up blockers allow it, then fill it in.
    const win = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await this.store.openFile(r.fileId));
      if (win) {
        win.opener = null;
        win.location.href = url;
      } else window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      win?.close();
      this.toast.error(err, 'The report could not be opened.');
    }
  }
}
