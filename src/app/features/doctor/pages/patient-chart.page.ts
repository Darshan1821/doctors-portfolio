import { Component, Injector, computed, inject, input, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import { Router, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideFileText,
  LucideMessageCircle,
  LucidePhone,
  LucideUpload,
} from '@lucide/angular';
import { dayLabel, slotLabel } from '../../../data/booking/booking-ui';
import { todayIst } from '../../../shared/time/ist';
import { Appointment, CONSULT_TYPES } from '../../../data/booking/types';
import {
  ClinicalNote,
  MAX_REPORT_BYTES,
  PatientRecord,
  REPORT_TYPES,
  Report,
  ageSex,
} from '../../../data/clinical/types';
import { telUrl, whatsappUrl } from '../../../data/site-content';
import { valueOf } from '../../../shared/resource-value';
import { EmptyState } from '../../../shared/ui/empty-state';
import { formatDateTime } from '../../../shared/ui/format';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { StatusChip } from '../../../shared/ui/status-chip';
import { Toast } from '../../../shared/ui/toast';
import { Prescription } from '../../../data/clinical/rx';
import { Pill } from '../../../shared/ui/pill';
import { DoctorPatients } from '../data/patients';
import { DoctorPrescriptions } from '../data/prescriptions';
import { DoctorAppointmentDialog } from '../ui/appointment-dialog';
import { WalkInDialog, WalkInDialogData } from '../ui/walk-in-dialog';
import { WorkspaceGate } from '../ui/workspace-gate';

/** DOC-21: one patient's visits with this doctor, their reports, and private notes. */
@Component({
  selector: 'app-doctor-patient-chart',
  imports: [
    PortalPage,
    WorkspaceGate,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatTabsModule,
    RouterLink,
    EmptyState,
    Skeleton,
    StatusChip,
    Pill,
    LucideArrowLeft,
    LucidePhone,
    LucideMessageCircle,
    LucideUpload,
    LucideFileText,
  ],
  template: `
    <app-portal-page [title]="p()?.name ?? 'Patient'" [description]="subtitle()">
      <a matButton routerLink="/doctor/patients" class="justify-self-start">
        <svg lucideArrowLeft matButtonIcon [size]="16" aria-hidden="true"></svg>All patients
      </a>
      <app-workspace-gate>
        @if (patient.isLoading() && !patient.hasValue()) {
          <app-skeleton label="Loading patient" [rows]="4" />
        } @else if (patient.error() || !p()) {
          <app-empty-state
            framed
            tone="error"
            title="This patient's records are not available"
            message="You can see a patient once you have confirmed a booking or added a walk-in for them."
          />
        } @else {
          <section class="card grid gap-3" aria-label="Contact and health">
            <div class="flex flex-wrap gap-2">
              @if (p()!.phone; as phone) {
                <a matButton="outlined" [href]="tel(phone)">
                  <svg lucidePhone matButtonIcon [size]="16" aria-hidden="true"></svg>{{ phone }}
                </a>
                <a matButton="outlined" [href]="wa(phone)" target="_blank" rel="noopener">
                  <svg lucideMessageCircle matButtonIcon [size]="16" aria-hidden="true"></svg
                  >WhatsApp
                </a>
              }
              <button matButton="filled" type="button" (click)="newRx()" [disabled]="starting()">
                New prescription
              </button>
              <button matButton="outlined" type="button" (click)="bookAgain()">
                Book follow-up
              </button>
            </div>
            @if (health().length) {
              <dl class="facts">
                @for (h of health(); track h.label) {
                  <dt>{{ h.label }}</dt>
                  <dd class="whitespace-pre-line">{{ h.value }}</dd>
                }
              </dl>
            } @else {
              <p class="m-0 text-sm text-ink-soft">
                No health details from the patient yet (allergies, conditions, current medicines).
              </p>
            }
          </section>

          <mat-tab-group
            mat-stretch-tabs="false"
            animationDuration="150ms"
            (selectedIndexChange)="openTab($event)"
          >
            <mat-tab label="Visits">
              <div class="tab">
                @if (visits.isLoading() && !visits.hasValue()) {
                  <app-skeleton label="Loading visits" [rows]="3" />
                } @else if (!visitList().length) {
                  <app-empty-state title="No visits with you yet" />
                } @else {
                  <ul class="rows" aria-label="Visits">
                    @for (a of visitList(); track a.id) {
                      <li>
                        <button type="button" class="row" (click)="openVisit(a)">
                          <span class="grid min-w-0 flex-1 text-left">
                            <span class="font-semibold">{{ slot(a) }}</span>
                            <span class="text-sm text-ink-soft"
                              >{{ types[a.type] }} · {{ a.locationName }}</span
                            >
                            @if (a.note) {
                              <span class="truncate text-sm">{{ a.note }}</span>
                            }
                          </span>
                          <app-status-chip [status]="a.status" />
                        </button>
                      </li>
                    }
                  </ul>
                }
              </div>
            </mat-tab>

            <mat-tab label="Prescriptions">
              <div class="tab">
                @if (rxList.isLoading() && !rxList.hasValue()) {
                  <app-skeleton label="Loading prescriptions" [rows]="2" />
                } @else if (rxList.error()) {
                  <app-empty-state tone="error" title="Prescriptions could not be loaded">
                    <button matButton="outlined" type="button" (click)="rxList.reload()">
                      Retry
                    </button>
                  </app-empty-state>
                } @else if (!rxRows().length) {
                  <app-empty-state title="No prescriptions yet" />
                } @else {
                  <ul class="rows" aria-label="Prescriptions">
                    @for (x of rxRows(); track x.id) {
                      <li>
                        <a class="row" [routerLink]="['/doctor/rx', x.id]">
                          <span class="grid min-w-0 flex-1 text-left">
                            <span class="font-semibold">{{
                              x.content.diagnosis.roga || 'Prescription'
                            }}</span>
                            <span class="text-sm text-ink-soft">
                              {{ day(x.date) }} · {{ x.content.medicines.length }}
                              {{ x.content.medicines.length === 1 ? 'medicine' : 'medicines' }} ·
                              {{ x.locationName }}{{ x.version > 1 ? ' · v' + x.version : '' }}
                            </span>
                          </span>
                          @if (x.status === 'draft') {
                            <app-pill tone="warn">Draft</app-pill>
                          } @else if (x.supersededBy) {
                            <app-pill tone="muted">Replaced</app-pill>
                          } @else {
                            <app-pill tone="success">Issued</app-pill>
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
                    <mat-label>Report title</mat-label>
                    <input
                      matInput
                      name="title"
                      [(ngModel)]="reportTitle"
                      maxlength="100"
                      placeholder="e.g. Blood test, Mar 2026"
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
                  PDF or image, up to 10 MB. The patient can see and download it.
                </p>
                @if (reports.isLoading() && !reports.hasValue()) {
                  <app-skeleton label="Loading reports" [rows]="2" />
                } @else if (reports.error()) {
                  <app-empty-state tone="error" title="Reports could not be loaded">
                    <button matButton="outlined" type="button" (click)="reports.reload()">
                      Retry
                    </button>
                  </app-empty-state>
                } @else if (!reportList().length) {
                  <app-empty-state title="No reports yet" />
                } @else {
                  <ul class="rows" aria-label="Reports">
                    @for (r of reportList(); track r.id) {
                      <li>
                        <button type="button" class="row" (click)="openReport(r)">
                          <svg
                            lucideFileText
                            [size]="20"
                            aria-hidden="true"
                            class="flex-none"
                          ></svg>
                          <span class="grid min-w-0 flex-1 text-left">
                            <span class="truncate font-semibold">{{ r.title || r.name }}</span>
                            <span class="text-sm text-ink-soft">
                              {{ when(r.createdAt) }} ·
                              {{
                                r.uploadedBy === 'patient'
                                  ? 'from the patient'
                                  : 'uploaded by a doctor'
                              }}
                              · {{ size(r.size) }}
                            </span>
                          </span>
                          <span class="text-sm font-semibold text-olive">Open</span>
                        </button>
                      </li>
                    }
                  </ul>
                }
              </div>
            </mat-tab>

            <mat-tab label="Private notes">
              <div class="tab">
                <form class="grid gap-2" (submit)="saveNote($event)" novalidate>
                  <mat-form-field subscriptSizing="dynamic">
                    <mat-label>{{ editing() ? 'Edit note' : 'New note' }}</mat-label>
                    <textarea
                      matInput
                      name="note"
                      rows="3"
                      maxlength="4000"
                      [(ngModel)]="noteText"
                    ></textarea>
                    <mat-hint>Only you can see these notes. The patient never does.</mat-hint>
                  </mat-form-field>
                  <div class="flex gap-2">
                    <button
                      matButton="filled"
                      type="submit"
                      [disabled]="savingNote() || noteText.trim().length < 2"
                    >
                      {{ savingNote() ? 'Saving…' : editing() ? 'Save changes' : 'Add note' }}
                    </button>
                    @if (editing()) {
                      <button matButton type="button" (click)="cancelEdit()">Cancel</button>
                    }
                  </div>
                </form>
                @if (notes.isLoading() && !notes.hasValue()) {
                  <app-skeleton label="Loading notes" [rows]="2" />
                } @else if (!noteList().length) {
                  <app-empty-state title="No notes yet" />
                } @else {
                  <ul class="notes" aria-label="Notes">
                    @for (n of noteList(); track n.id) {
                      <li>
                        <p class="m-0 whitespace-pre-line">{{ n.text }}</p>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-sm text-ink-soft">{{ when(n.createdAt) }}</span>
                          <button matButton type="button" (click)="edit(n)">Edit</button>
                        </div>
                      </li>
                    }
                  </ul>
                }
              </div>
            </mat-tab>
          </mat-tab-group>
        }
      </app-workspace-gate>
    </app-portal-page>
  `,
  styles: `
    .card {
      padding: 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.375rem 1rem;
      margin: 0;
    }
    .facts dt {
      color: var(--app-ink-soft);
    }
    .facts dd {
      margin: 0;
    }
    .tab {
      display: grid;
      gap: 1rem;
      padding-top: 1rem;
    }
    .rows,
    .notes {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      overflow: hidden;
    }
    .rows li + li,
    .notes li + li {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .row {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 0.75rem;
      min-height: 3.5rem;
      padding: 0.75rem 1.25rem;
      border: 0;
      background: transparent;
      color: var(--app-ink);
      font: inherit;
      cursor: pointer;
    }
    .row:hover {
      background: color-mix(in srgb, var(--app-olive) 6%, transparent);
    }
    .row:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: -2px;
    }
    .notes li {
      display: grid;
      gap: 0.25rem;
      padding: 0.75rem 1.25rem;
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
    @media (max-width: 599px) {
      .facts {
        grid-template-columns: 1fr;
      }
      .facts dd {
        margin-bottom: 0.5rem;
      }
    }
  `,
})
export class DoctorPatientChartPage {
  /** Route param. */
  readonly id = input.required<string>();

  private readonly patients = inject(DoctorPatients);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly toast = inject(Toast);
  private readonly prescriptions = inject(DoctorPrescriptions);
  private readonly router = inject(Router);

  protected readonly types = CONSULT_TYPES;
  protected readonly slot = slotLabel;
  protected readonly when = formatDateTime;
  protected readonly tel = telUrl;
  protected readonly accept = REPORT_TYPES.join(',');

  protected readonly patient = resource({
    params: () => this.id(),
    loader: ({ params }) => this.patients.patient(params),
  });
  protected readonly p = computed(() => valueOf(this.patient));
  protected readonly subtitle = computed(() => {
    const p = this.p();
    return [ageSex(p), p?.city].filter(Boolean).join(' · ');
  });
  protected readonly health = computed(() => {
    const h = this.p()?.healthProfile;
    const rows = [
      { label: 'Allergies', value: h?.allergies },
      { label: 'Conditions', value: h?.conditions },
      { label: 'Current medicines', value: h?.medicines },
      { label: 'Lifestyle', value: h?.lifestyle },
      { label: 'Prakriti', value: prakritiFact(this.p()) },
    ];
    return rows.filter((r): r is { label: string; value: string } => !!r.value?.trim());
  });

  /** Tabs load on first open, so a quick look at visits costs no report or note reads. */
  private readonly seen = signal(new Set<number>([0]));
  protected openTab(i: number): void {
    if (!this.seen().has(i)) this.seen.update((s) => new Set(s).add(i));
  }

  protected readonly visits = resource({
    params: () => (this.p() ? this.id() : undefined),
    loader: ({ params }) => this.patients.appointments(params),
  });
  protected readonly visitList = computed<Appointment[]>(() => valueOf(this.visits) ?? []);

  protected readonly reports = resource({
    params: () => (this.p() && this.seen().has(2) ? this.id() : undefined),
    loader: ({ params }) => this.patients.reports(params),
  });
  protected readonly reportList = computed<Report[]>(() => valueOf(this.reports) ?? []);

  protected readonly notes = resource({
    params: () => (this.p() && this.seen().has(3) ? this.id() : undefined),
    loader: ({ params }) => this.patients.notes(params),
  });
  protected readonly noteList = computed<ClinicalNote[]>(() => valueOf(this.notes) ?? []);

  protected readonly rxList = resource({
    params: () => (this.p() && this.seen().has(1) ? this.id() : undefined),
    loader: ({ params }) => this.prescriptions.forPatient(params),
  });
  protected readonly rxRows = computed<Prescription[]>(() => valueOf(this.rxList) ?? []);
  protected readonly day = dayLabel;
  protected readonly starting = signal(false);

  /** Opens today's draft for today's visit if there is one, else starts a new draft. */
  protected async newRx(): Promise<void> {
    const p = this.p();
    if (!p) return;
    this.starting.set(true);
    try {
      const today = todayIst();
      const visit = this.visitList().find((a) => a.date === today && a.status !== 'CANCELLED');
      const id = visit
        ? await this.prescriptions.draftForVisit(visit)
        : await this.prescriptions.createDraft(p);
      await this.router.navigate(['/doctor/rx', id]);
    } catch (err) {
      this.toast.error(err, 'Could not start a prescription.');
    } finally {
      this.starting.set(false);
    }
  }

  protected wa(phone: string): string {
    return whatsappUrl(
      phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1'),
      `Namaste ${this.p()?.name ?? ''},`,
    );
  }

  protected size(bytes: number): string {
    return bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  protected openVisit(a: Appointment): void {
    this.dialog
      .open(DoctorAppointmentDialog, {
        data: a,
        injector: this.injector,
        width: '36rem',
        maxWidth: '96vw',
      })
      .afterClosed()
      .subscribe((result?: boolean | 'again') => {
        if (result === 'again') this.bookAgain(a.location);
        else if (result) this.visits.reload();
      });
  }

  protected bookAgain(location?: string): void {
    const p = this.p();
    if (!p) return;
    const data: WalkInDialogData = {
      patientId: p.id,
      patientName: p.name,
      location: location ?? this.visitList()[0]?.location,
    };
    this.dialog
      .open(WalkInDialog, { data, injector: this.injector, width: '40rem', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((ok) => ok && this.visits.reload());
  }

  // ---------------------------------------------------------------- reports

  protected reportTitle = '';
  protected readonly picked = signal<File | null>(null);
  protected readonly uploading = signal(false);

  protected pick(file: File | undefined): void {
    if (!file) return;
    if (!REPORT_TYPES.includes(file.type)) {
      this.toast.error(null, 'Choose a PDF, JPEG, PNG or WebP file.');
      return;
    }
    if (file.size > MAX_REPORT_BYTES) {
      this.toast.error(null, 'Files must be 10 MB or smaller.');
      return;
    }
    this.picked.set(file);
    if (!this.reportTitle.trim()) this.reportTitle = file.name.replace(/\.[^.]+$/, '');
  }

  protected async upload(event: Event): Promise<void> {
    event.preventDefault();
    const file = this.picked();
    if (!file) return;
    this.uploading.set(true);
    try {
      await this.patients.uploadReport(this.id(), file, this.reportTitle.trim());
      this.toast.ok('Report uploaded. The patient can see it now.');
      this.picked.set(null);
      this.reportTitle = '';
      this.reports.reload();
    } catch (err) {
      this.toast.error(err, 'Upload failed. Please try again.');
    } finally {
      this.uploading.set(false);
    }
  }

  protected async openReport(r: Report): Promise<void> {
    // Open the tab first (in the click) so pop-up blockers allow it, then fill it in.
    const win = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await this.patients.openFile(r.fileId));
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

  // ---------------------------------------------------------------- notes

  protected noteText = '';
  protected readonly editing = signal<ClinicalNote | null>(null);
  protected readonly savingNote = signal(false);

  protected edit(n: ClinicalNote): void {
    this.editing.set(n);
    this.noteText = n.text;
  }
  protected cancelEdit(): void {
    this.editing.set(null);
    this.noteText = '';
  }

  protected async saveNote(event: Event): Promise<void> {
    event.preventDefault();
    const text = this.noteText.trim();
    if (text.length < 2) return;
    this.savingNote.set(true);
    try {
      const n = this.editing();
      if (n) await this.patients.editNote(n.id, text);
      else await this.patients.addNote(this.id(), text);
      this.toast.ok('Note saved.');
      this.cancelEdit();
      this.notes.reload();
    } catch (err) {
      this.toast.error(err, 'The note could not be saved.');
    } finally {
      this.savingNote.set(false);
    }
  }
}

function prakritiFact(p: PatientRecord | null | undefined): string | null | undefined {
  const q = p?.prakritiQuiz;
  if (!p?.prakriti || !q) return p?.prakriti;
  return `${p.prakriti} (patient's quiz: V ${q.vata}%, P ${q.pitta}%, K ${q.kapha}%)`;
}
