import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { LucideCheck, LucideFileText, LucideX } from '@lucide/angular';
import { DoctorProfile, LegacyDoctorDoc, toDoctorProfile } from '../../../data/models';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { AdminApi } from '../data/admin-api';
import { AdminData } from '../../../data/admin-data';
import { ApplicationStatus, DoctorApplication } from '../data/admin-models';
import { PortalPage } from '../../../shared/ui/portal-page';
import { doctorName, formatDateTime } from '../../../shared/ui/format';
import { Pill, PillTone } from '../../../shared/ui/pill';
import { AskReason } from '../ui/reason-dialog';
import { Toast } from '../../../shared/ui/toast';

type Filter = ApplicationStatus | 'all';

const APP_TONE: Record<ApplicationStatus, PillTone> = {
  pending: 'warn',
  approved: 'success',
  rejected: 'danger',
};

/** ADM-3: review applications (approve / reject with reason) and suspend or reinstate doctors. */
@Component({
  selector: 'app-admin-doctors',
  imports: [
    PortalPage,
    MatTabsModule,
    MatButtonModule,
    MatButtonToggleModule,
    Pill,
    Skeleton,
    EmptyState,
    LucideCheck,
    LucideX,
    LucideFileText,
  ],
  template: `
    <app-portal-page
      title="Doctors"
      description="Approve new doctors and manage who can use the doctor workspace."
    >
      <mat-tab-group mat-stretch-tabs="false" animationDuration="150ms">
        <mat-tab [label]="'Applications' + (pendingCount() ? ' (' + pendingCount() + ')' : '')">
          <div class="grid gap-4 pt-5">
            <mat-button-toggle-group
              [value]="filter()"
              (change)="filter.set($event.value)"
              aria-label="Filter applications"
              hideSingleSelectionIndicator
            >
              <mat-button-toggle value="pending">Pending</mat-button-toggle>
              <mat-button-toggle value="approved">Approved</mat-button-toggle>
              <mat-button-toggle value="rejected">Rejected</mat-button-toggle>
              <mat-button-toggle value="all">All</mat-button-toggle>
            </mat-button-toggle-group>

            @if (applications.isLoading() && !applications.hasValue()) {
              <app-skeleton label="Loading applications" [rows]="3" />
            } @else if (applications.error()) {
              <app-empty-state
                framed
                tone="error"
                title="Applications could not be loaded"
                message="Check your connection and try again."
              >
                <button matButton="outlined" type="button" (click)="applications.reload()">
                  Retry
                </button>
              </app-empty-state>
            } @else if (!visible().length) {
              <app-empty-state
                framed
                [title]="filter() === 'pending' ? 'No applications waiting' : 'Nothing here'"
                message="Doctors apply from the doctor sign-in page. New applications show up here and you get an email."
              />
            } @else {
              <ul class="cards" aria-label="Applications">
                @for (a of visible(); track a.id) {
                  <li class="card">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <div class="grid gap-0.5">
                        <h2 class="m-0 text-xl">{{ name(a) }}</h2>
                        @if (a.designation) {
                          <p class="m-0 text-sm text-ink-soft">{{ a.designation }}</p>
                        }
                      </div>
                      <app-pill [tone]="tone(a.status)">{{ label(a.status) }}</app-pill>
                    </div>
                    <dl class="facts">
                      <div>
                        <dt>Registration</dt>
                        <dd>
                          {{ a.registration?.number || '—'
                          }}{{ a.registration?.council ? ' · ' + a.registration?.council : '' }}
                        </dd>
                      </div>
                      <div>
                        <dt>Experience</dt>
                        <dd>
                          {{
                            a.experienceYears !== undefined && a.experienceYears !== null
                              ? a.experienceYears + ' years'
                              : '—'
                          }}
                        </dd>
                      </div>
                      <div>
                        <dt>Email</dt>
                        <dd>{{ a.email || '—' }}</dd>
                      </div>
                      <div>
                        <dt>Phone</dt>
                        <dd>{{ a.phone || '—' }}</dd>
                      </div>
                      <div>
                        <dt>Applied</dt>
                        <dd>{{ when(a.submittedAt) }}</dd>
                      </div>
                      @if (a.qualifications?.length) {
                        <div>
                          <dt>Qualifications</dt>
                          <dd>{{ a.qualifications!.join(', ') }}</dd>
                        </div>
                      }
                      @if (a.specializations?.length) {
                        <div>
                          <dt>Specialisations</dt>
                          <dd>{{ a.specializations!.join(', ') }}</dd>
                        </div>
                      }
                      @if (a.resubmitted) {
                        <div>
                          <dt>Note</dt>
                          <dd>Resubmitted after changes</dd>
                        </div>
                      }
                    </dl>
                    @if (a.status === 'rejected' && a.reviewNote) {
                      <p class="m-0 rounded-md bg-sand-light p-3 text-sm">
                        Reason given: {{ a.reviewNote }}
                      </p>
                    }
                    <div class="flex flex-wrap gap-2">
                      @if (a.certificateFileId) {
                        <button matButton="outlined" type="button" (click)="certificate(a)">
                          <svg lucideFileText matButtonIcon [size]="18" aria-hidden="true"></svg>
                          View certificate
                        </button>
                      }
                      @if (a.status !== 'approved') {
                        <button
                          matButton="filled"
                          type="button"
                          [disabled]="busy() === a.id"
                          (click)="approve(a)"
                        >
                          <svg lucideCheck matButtonIcon [size]="18" aria-hidden="true"></svg>
                          Approve
                        </button>
                      }
                      @if (a.status === 'pending') {
                        <button
                          matButton
                          type="button"
                          [disabled]="busy() === a.id"
                          (click)="reject(a)"
                        >
                          <svg lucideX matButtonIcon [size]="18" aria-hidden="true"></svg>
                          Reject
                        </button>
                      }
                    </div>
                  </li>
                }
              </ul>
            }
          </div>
        </mat-tab>

        <mat-tab label="All doctors">
          <div class="grid gap-4 pt-5">
            @if (doctors.isLoading() && !doctors.hasValue()) {
              <app-skeleton label="Loading doctors" [rows]="3" />
            } @else if (doctors.error()) {
              <app-empty-state framed tone="error" title="Doctors could not be loaded">
                <button matButton="outlined" type="button" (click)="doctors.reload()">Retry</button>
              </app-empty-state>
            } @else if (!doctors.value()?.length) {
              <app-empty-state
                framed
                title="No doctors yet"
                message="Approved doctors appear here."
              />
            } @else {
              <ul class="cards" aria-label="Doctors">
                @for (d of doctors.value(); track d.id) {
                  <li class="card">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <div class="grid gap-0.5">
                        <h2 class="m-0 text-xl">{{ name(d) }}</h2>
                        @if (d.designation) {
                          <p class="m-0 text-sm text-ink-soft">{{ d.designation }}</p>
                        }
                      </div>
                      <div class="flex flex-wrap gap-2">
                        <app-pill [tone]="d.status ? 'success' : 'danger'">{{
                          d.status ? 'Active' : 'Suspended'
                        }}</app-pill>
                        <app-pill [tone]="d.published === false ? 'muted' : 'info'">
                          {{ d.published === false ? 'Not published' : 'On website' }}
                        </app-pill>
                      </div>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      @if (d.status && d.uid) {
                        <button
                          matButton="outlined"
                          type="button"
                          [disabled]="busy() === d.id"
                          (click)="grantAccess(d)"
                        >
                          Give workspace access
                        </button>
                      } @else if (d.status) {
                        <span class="self-center text-sm text-ink-soft"
                          >No sign-in account linked</span
                        >
                      }
                      @if (d.status) {
                        <button
                          matButton
                          type="button"
                          class="danger"
                          [disabled]="busy() === d.id"
                          (click)="suspend(d)"
                        >
                          Suspend
                        </button>
                      } @else {
                        <button
                          matButton="outlined"
                          type="button"
                          [disabled]="busy() === d.id"
                          (click)="reinstate(d)"
                        >
                          Reinstate
                        </button>
                      }
                    </div>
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
    .cards {
      display: grid;
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .card {
      display: grid;
      gap: 1rem;
      padding: 1.25rem;
      border-radius: var(--app-radius-lg);
      border: 1px solid var(--mat-sys-outline-variant);
      background: #fff;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
      gap: 0.75rem 1.5rem;
      margin: 0;
    }
    .facts dt {
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--app-ink-soft);
    }
    .facts dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .danger {
      --mat-button-text-label-text-color: var(--mat-sys-error);
    }
  `,
})
export class AdminDoctorsPage {
  private readonly data = inject(AdminData);
  private readonly api = inject(AdminApi);
  private readonly confirm = inject(Confirm);
  private readonly reason = inject(AskReason);
  private readonly toast = inject(Toast);

  protected readonly filter = signal<Filter>('pending');
  protected readonly busy = signal<string | null>(null);

  protected readonly applications = resource({
    // Sorted here: an orderBy would silently drop documents without `submittedAt`.
    loader: async () =>
      (await this.data.list<DoctorApplication>('doctorApplications')).sort(
        (a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0),
      ),
  });
  protected readonly doctors = resource({
    loader: async () =>
      (
        await this.data.list<LegacyDoctorDoc & Partial<DoctorProfile>>('doctors', {
          orderBy: ['firstName'],
        })
      ).map(toDoctorProfile),
  });

  protected readonly pendingCount = computed(
    () => (this.applications.value() ?? []).filter((a) => a.status === 'pending').length,
  );
  protected readonly visible = computed(() => {
    const f = this.filter();
    const all = this.applications.value() ?? [];
    return f === 'all' ? all : all.filter((a) => a.status === f);
  });

  protected readonly name = doctorName;
  protected readonly when = formatDateTime;
  protected tone(s: ApplicationStatus): PillTone {
    return APP_TONE[s] ?? 'muted';
  }
  protected label(s: ApplicationStatus): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  protected async certificate(a: DoctorApplication): Promise<void> {
    try {
      await this.api.openCertificate(a.certificateFileId!);
    } catch (err) {
      this.toast.error(err, 'The certificate could not be opened.');
    }
  }

  protected async approve(a: DoctorApplication): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Approve ${this.name(a)}?`,
      message:
        'They get access to the doctor workspace and an email. Their profile stays off the website until they publish it.',
      confirmLabel: 'Approve',
    });
    if (!ok) return;
    await this.run(a.id, () => this.api.approveDoctor(a.id), `${this.name(a)} approved.`);
    this.doctors.reload();
  }

  protected async reject(a: DoctorApplication): Promise<void> {
    const reason = await this.reason.ask({
      title: `Reject ${this.name(a)}?`,
      message: 'The applicant sees this reason and can apply again.',
      label: 'Reason',
      confirmLabel: 'Reject application',
      destructive: true,
    });
    if (!reason) return;
    await this.run(a.id, () => this.api.rejectDoctor(a.id, reason), 'Application rejected.');
  }

  protected async suspend(d: DoctorProfile): Promise<void> {
    const reason = await this.reason.ask({
      title: `Suspend ${this.name(d)}?`,
      message:
        'Their profile is hidden from the website, they are signed out and cannot use the doctor workspace. Patient records are kept.',
      label: 'Reason (kept in the audit log)',
      confirmLabel: 'Suspend',
      destructive: true,
    });
    if (!reason) return;
    await this.run(
      d.id,
      () => this.api.setDoctorSuspended(d.id, true, reason),
      'Doctor suspended.',
    );
    this.doctors.reload();
  }

  /**
   * Adds the doctor role to the profile's linked account (e.g. the legacy profile,
   * which was never approved in-app). Safe to repeat.
   */
  protected async grantAccess(d: DoctorProfile): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Give ${this.name(d)} workspace access?`,
      message:
        'Their linked Google account can then open the doctor workspace to edit this profile, timings and payments. They may need to sign out and back in.',
      confirmLabel: 'Give access',
    });
    if (!ok) return;
    await this.run(d.id, () => this.api.setDoctorSuspended(d.id, false), 'Access given.');
  }

  protected async reinstate(d: DoctorProfile): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Reinstate ${this.name(d)}?`,
      message: 'They regain access to the doctor workspace and their profile is shown again.',
      confirmLabel: 'Reinstate',
    });
    if (!ok) return;
    await this.run(d.id, () => this.api.setDoctorSuspended(d.id, false), 'Doctor reinstated.');
    this.doctors.reload();
  }

  private async run(id: string, action: () => Promise<unknown>, done: string): Promise<void> {
    this.busy.set(id);
    try {
      await action();
      this.toast.ok(done);
      this.applications.reload();
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
    }
  }
}
