import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCalendarPlus,
  LucideCopy,
  LucideDownload,
  LucideMapPin,
  LucideSmartphone,
  LucideVideo,
} from '@lucide/angular';
import { ApiError } from '../../../core/api/worker-api';
import { APP_ENVIRONMENT } from '../../../core/config/app-environment';
import {
  BookingApi,
  MAX_PROOF_BYTES,
  PAYMENT_PROOF_TYPES,
} from '../../../data/booking/booking-api';
import {
  beforeCutoff,
  download,
  googleCalendarUrl,
  icsFile,
  nextStep,
  qrDataUrl,
  slotLabel,
  upiUri,
} from '../../../data/booking/booking-ui';
import { Appointment, CONSULT_TYPES, UTR_RE } from '../../../data/booking/types';
import { FirestoreData } from '../../../data/firestore-data';
import { Clinic } from '../../../data/models';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { DateStrip } from '../../../shared/ui/date-strip';
import { EmptyState } from '../../../shared/ui/empty-state';
import { formatDateTime } from '../../../shared/ui/format';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { StatusChip } from '../../../shared/ui/status-chip';
import { TimeSlotPicker } from '../../../shared/ui/time-slot-picker';
import { Toast } from '../../../shared/ui/toast';
import { PatientStore } from '../data/patient-store';
import { FeedbackPanel } from '../ui/feedback-panel';

/** PAT-13, PAT-15 to PAT-18: one appointment, its payment, changes and history. */
@Component({
  selector: 'app-patient-appointment',
  imports: [
    FeedbackPanel,
    PortalPage,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
    StatusChip,
    DateStrip,
    TimeSlotPicker,
    Skeleton,
    EmptyState,
    LucideArrowLeft,
    LucideCalendarPlus,
    LucideCopy,
    LucideDownload,
    LucideMapPin,
    LucideSmartphone,
    LucideVideo,
  ],
  template: `
    <app-portal-page title="Appointment">
      <a matButton routerLink="/patient/appointments" class="back justify-self-start">
        <svg lucideArrowLeft matButtonIcon [size]="18" aria-hidden="true"></svg>All appointments
      </a>
      @if (appt.isLoading() && !appt.hasValue()) {
        <app-skeleton label="Loading appointment" [rows]="5" />
      } @else if (appt.error() || (appt.hasValue() && !appt.value())) {
        <app-empty-state framed tone="error" title="Appointment not found">
          <a matButton="outlined" routerLink="/patient/appointments">Back to appointments</a>
        </app-empty-state>
      } @else if (a(); as a) {
        <section class="panel head" aria-labelledby="who">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="grid gap-1">
              <h2 id="who" class="m-0 text-2xl">{{ a.doctorName }}</h2>
              <p class="m-0 text-lg">{{ slot(a) }}</p>
              <p class="m-0 text-ink-soft">{{ a.locationName }} · {{ types[a.type] }}</p>
            </div>
            <app-status-chip [status]="a.status" />
          </div>
          @if (queueNote(a); as q) {
            <p class="m-0 note live" role="status">{{ q }}</p>
          }
          @if (step(a); as s) {
            <p class="m-0 note" role="status">{{ s }}</p>
          }
          @if (
            a.reason &&
            (a.status === 'REJECTED' || a.status === 'CANCELLED' || a.status === 'EXPIRED')
          ) {
            <p class="m-0 text-sm"><strong>Reason:</strong> {{ a.reason }}</p>
          }
          @if (a.reschedule; as r) {
            <p class="m-0 text-sm">
              <strong>Requested new time:</strong> {{ slot(r) }}. Your current time stays booked
              until the doctor decides.
            </p>
          }
          @if (a.refund; as r) {
            <p class="m-0 text-sm">
              <strong>Refund ₹{{ r.amount }}:</strong>
              {{
                r.status === 'refunded'
                  ? 'sent' + (r.ref ? ' (ref ' + r.ref + ')' : '')
                  : 'being arranged by the doctor'
              }}
            </p>
          }
          @if (a.payment.mode === 'upi' && a.payment.verifiedAt) {
            <a
              matButton="outlined"
              class="justify-self-start"
              [routerLink]="['/patient/print/receipt', a.id]"
              target="_blank"
              ><svg lucideDownload matButtonIcon [size]="18" aria-hidden="true"></svg>Payment
              receipt</a
            >
          }
        </section>

        @if (a.status === 'HELD') {
          <section class="panel" aria-labelledby="pay">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="pay" class="m-0 text-2xl">Pay ₹{{ a.payment.amount }}</h2>
              @if (remaining(); as r) {
                <span class="timer" [class.low]="r.low" role="timer" aria-live="off"
                  >Held for {{ r.text }}</span
                >
              } @else {
                <span class="timer low">Hold ended</span>
              }
            </div>
            @if (pay.isLoading()) {
              <app-skeleton label="Loading payment details" [rows]="3" />
            } @else if (pay.error()) {
              <app-empty-state framed tone="error" title="Payment details could not be loaded">
                <button matButton="outlined" type="button" (click)="pay.reload()">Retry</button>
              </app-empty-state>
            } @else if (pay.value(); as p) {
              <div class="checkout">
                <div class="qr">
                  @if (qr()) {
                    <img
                      [src]="qr()"
                      width="200"
                      height="200"
                      alt="UPI QR code to pay {{ p.payeeName }}"
                    />
                  }
                  <span class="text-sm text-ink-soft">Scan with any UPI app</span>
                </div>
                <dl class="facts">
                  <dt>Pay to</dt>
                  <dd>{{ p.payeeName }}</dd>
                  @if (p.upiId) {
                    <dt>UPI ID</dt>
                    <dd class="flex items-center gap-1">
                      <span class="mono">{{ p.upiId }}</span>
                      <button
                        matIconButton
                        type="button"
                        (click)="copy(p.upiId)"
                        aria-label="Copy UPI ID"
                      >
                        <svg lucideCopy [size]="16" aria-hidden="true"></svg>
                      </button>
                    </dd>
                  }
                  <dt>Amount</dt>
                  <dd>₹{{ p.amount }}</dd>
                  <dt>Note / remark</dt>
                  <dd class="flex items-center gap-1">
                    <span class="mono">{{ p.ref }}</span>
                    <button
                      matIconButton
                      type="button"
                      (click)="copy(p.ref)"
                      aria-label="Copy payment note"
                    >
                      <svg lucideCopy [size]="16" aria-hidden="true"></svg>
                    </button>
                  </dd>
                </dl>
              </div>
              @if (link(); as l) {
                <a matButton="outlined" [href]="l" class="upi-app justify-self-start">
                  <svg lucideSmartphone matButtonIcon [size]="18" aria-hidden="true"></svg>Pay with
                  a UPI app
                </a>
              }
              <form class="grid gap-3" (submit)="submitUtr($event)" novalidate>
                <p class="m-0 text-sm text-ink-soft">
                  After paying, enter the 12-digit UTR (also called UPI reference or transaction ID)
                  from your UPI app's payment details.
                </p>
                <mat-form-field>
                  <mat-label>UTR / UPI reference</mat-label>
                  <input
                    matInput
                    name="utr"
                    inputmode="numeric"
                    autocomplete="off"
                    maxlength="14"
                    [(ngModel)]="utr"
                    placeholder="12 digits"
                  />
                  <mat-hint>e.g. 412345678901</mat-hint>
                </mat-form-field>
                <label class="file">
                  <span class="text-sm font-semibold">Payment screenshot (optional)</span>
                  <input type="file" [accept]="proofTypes" (change)="pickProof($event)" />
                  @if (proof()) {
                    <span class="text-sm text-ink-soft">{{ proof()!.name }}</span>
                  }
                </label>
                @if (payError()) {
                  <p class="m-0 text-sm text-error" role="alert">{{ payError() }}</p>
                }
                <div class="flex justify-end">
                  <button matButton="filled" type="submit" [disabled]="busy()">
                    {{ busy() ? 'Sending…' : 'I have paid' }}
                  </button>
                </div>
              </form>
            }
          </section>
        }

        @if (rx.value(); as r) {
          <section class="panel" aria-labelledby="rx-h">
            <h2 id="rx-h" class="m-0 text-xl">Your prescription</h2>
            <p class="m-0 text-sm text-ink-soft">
              {{ r.content.diagnosis.roga || 'Issued by ' + r.doctorName }} ·
              {{ r.content.medicines.length }}
              {{ r.content.medicines.length === 1 ? 'medicine' : 'medicines' }}
            </p>
            <div class="flex flex-wrap gap-2">
              <a matButton="filled" [routerLink]="['/patient/records/rx', r.id]">View</a>
              <a matButton="outlined" [routerLink]="['/patient/print/rx', r.id]" target="_blank"
                >Print</a
              >
            </div>
          </section>
        }

        <app-feedback-panel [appointment]="a" />

        @if (a.status === 'CONFIRMED' || a.status === 'RESCHEDULE_REQUESTED') {
          <section class="panel" aria-labelledby="plan">
            <h2 id="plan" class="m-0 text-xl">Plan your visit</h2>
            <div class="flex flex-wrap gap-2">
              <a matButton="outlined" [href]="gcal(a)" target="_blank" rel="noopener">
                <svg lucideCalendarPlus matButtonIcon [size]="18" aria-hidden="true"></svg>Google
                Calendar
              </a>
              <button matButton="outlined" type="button" (click)="saveIcs(a)">
                <svg lucideDownload matButtonIcon [size]="18" aria-hidden="true"></svg>Other
                calendars (.ics)
              </button>
              @if (mapUrl(); as m) {
                <a matButton="outlined" [href]="m" target="_blank" rel="noopener">
                  <svg lucideMapPin matButtonIcon [size]="18" aria-hidden="true"></svg>Directions
                </a>
              }
            </div>
            @if (a.location === 'online') {
              @if (a.meetingLink) {
                <div class="grid gap-2">
                  <a
                    matButton="filled"
                    class="justify-self-start"
                    [href]="a.meetingLink"
                    target="_blank"
                    rel="noopener"
                  >
                    <svg lucideVideo matButtonIcon [size]="18" aria-hidden="true"></svg>Join video
                    consultation
                  </a>
                  <p class="m-0 text-sm text-ink-soft">
                    Join a few minutes early and allow the camera and microphone. Link:
                    <span class="link-text">{{ a.meetingLink }}</span>
                  </p>
                </div>
              } @else {
                <p class="m-0 text-sm text-ink-soft">
                  The doctor will share the video link before the consultation.
                </p>
              }
            }
          </section>
        }

        @if (canAct()) {
          <section class="panel" aria-labelledby="change">
            <h2 id="change" class="m-0 text-xl">Need to change it?</h2>
            @if (!cutoffKnown()) {
              <app-skeleton label="Checking what can be changed" [rows]="1" />
            } @else if (!inTime(a) && a.status !== 'HELD') {
              <p class="m-0 text-ink-soft">
                It is less than {{ cutoff() }} hours to your appointment, so please call the clinic
                to change or cancel.
              </p>
            } @else {
              <p class="m-0 text-sm text-ink-soft">
                You can change or cancel online up to {{ cutoff() }} hours before.
                @if (a.status === 'CONFIRMED' && !a.rescheduleCount) {
                  You can move it once; the doctor approves the new time.
                }
              </p>
              @if (picking()) {
                <app-date-strip
                  [start]="today"
                  [count]="21"
                  label="Choose a new day"
                  [(selected)]="newDate"
                />
                @if (newDay.isLoading()) {
                  <app-skeleton label="Loading times" [rows]="2" />
                } @else if (newDate()) {
                  <app-time-slot-picker [slots]="newSlots()" [(selected)]="newStart" />
                }
                <div class="flex flex-wrap justify-end gap-2">
                  <button matButton type="button" (click)="picking.set(false)">Back</button>
                  <button
                    matButton="filled"
                    type="button"
                    [disabled]="!newStart() || busy()"
                    (click)="requestMove()"
                  >
                    Ask for this time
                  </button>
                </div>
              } @else {
                <div class="flex flex-wrap gap-2">
                  @if (a.status === 'CONFIRMED' && !a.rescheduleCount) {
                    <button matButton="outlined" type="button" (click)="picking.set(true)">
                      Choose another time
                    </button>
                  }
                  <button
                    matButton
                    type="button"
                    class="danger"
                    (click)="cancel()"
                    [disabled]="busy()"
                  >
                    {{ a.status === 'HELD' ? 'Release this time' : 'Cancel appointment' }}
                  </button>
                </div>
              }
            }
          </section>
        }

        @if (history.value()?.length) {
          <section class="panel" aria-labelledby="hist">
            <h2 id="hist" class="m-0 text-xl">History</h2>
            <ol class="timeline">
              @for (e of history.value() ?? []; track e.id) {
                <li>
                  <span class="font-semibold">{{ eventLabel(e.to, e.from) }}</span>
                  <span class="text-sm text-ink-soft"
                    >{{ when(e.at) }}{{ e.note ? ' · ' + e.note : '' }}</span
                  >
                </li>
              }
            </ol>
          </section>
        }
      }
    </app-portal-page>
  `,
  styles: `
    .link-text {
      overflow-wrap: anywhere;
    }
    .panel {
      display: grid;
      gap: 1rem;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      min-width: 0;
    }
    .note.live {
      background: color-mix(in srgb, var(--app-gold) 18%, #fff);
      font-weight: 600;
    }
    .note {
      padding: 0.75rem 1rem;
      border-radius: var(--app-radius-md);
      background: var(--app-sand-light);
    }
    .timer {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--app-olive-dark);
    }
    .timer.low {
      color: var(--mat-sys-error);
    }
    .checkout {
      display: grid;
      gap: 1.5rem;
      align-items: center;
    }
    @media (min-width: 640px) {
      .checkout {
        grid-template-columns: auto 1fr;
      }
    }
    .qr {
      display: grid;
      justify-items: center;
      gap: 0.5rem;
    }
    .qr img {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-md);
      background: #fff;
    }
    .facts {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.25rem 1rem;
      align-items: center;
      margin: 0;
    }
    .facts dt {
      color: var(--app-ink-soft);
      font-size: 0.875rem;
    }
    .facts dd {
      margin: 0;
      font-weight: 600;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .mono {
      font-family: ui-monospace, monospace;
    }
    .file {
      display: grid;
      gap: 0.25rem;
    }
    .timeline {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0 0 0 1rem;
      border-left: 2px solid var(--app-sand-light);
      list-style: none;
    }
    .timeline li {
      display: grid;
    }
    .danger {
      color: var(--mat-sys-error);
    }
    /* "Pay with a UPI app" opens an app: only useful on phones. */
    @media (hover: hover) and (pointer: fine) {
      .upi-app {
        display: none;
      }
    }
  `,
})
export class PatientAppointmentPage {
  readonly id = input.required<string>();

  private readonly store = inject(PatientStore);
  private readonly api = inject(BookingApi);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);
  private readonly confirm = inject(Confirm);
  private readonly siteUrl = inject(APP_ENVIRONMENT).siteUrl;

  protected readonly types = CONSULT_TYPES;
  protected readonly slot = slotLabel;
  protected readonly step = nextStep;
  protected readonly when = formatDateTime;
  protected readonly today = todayIst();
  protected readonly proofTypes = PAYMENT_PROOF_TYPES.join(',');

  protected readonly appt = resource({
    params: () => this.id(),
    loader: ({ params }) => this.store.appointment(params),
  });
  protected readonly a = computed(() => valueOf(this.appt));
  protected readonly history = resource({
    params: () => (this.a() ? { id: this.id(), v: this.a()!.status } : undefined),
    loader: ({ params }) => this.store.events(params.id),
  });

  /** The prescription from this visit, looked up once the visit has happened. */
  protected readonly rx = resource({
    params: () => {
      const a = this.a();
      return a &&
        ['CHECKED_IN', 'COMPLETED', 'CONFIRMED'].includes(a.status) &&
        a.date <= this.today
        ? this.id()
        : undefined;
    },
    loader: ({ params }) => this.store.prescriptionFor(params).catch(() => undefined),
  });

  /** UPI details: only for a booking awaiting payment. */
  protected readonly pay = resource({
    params: () => (this.a()?.status === 'HELD' ? this.id() : undefined),
    loader: ({ params }) => this.api.checkout(params),
  });
  protected readonly link = computed(() => {
    const p = valueOf(this.pay);
    return p?.upiId
      ? upiUri({ upiId: p.upiId, payeeName: p.payeeName, amount: p.amount, ref: p.ref })
      : null;
  });
  protected readonly qr = signal<string | null>(null);

  private readonly clinic = resource({
    params: () => {
      const loc = this.a()?.location;
      return loc && loc !== 'online' ? loc : undefined;
    },
    loader: ({ params }) => this.data.cachedGet<Clinic>(`clinics/${params}`),
  });
  protected readonly mapUrl = computed(() => {
    const c = valueOf(this.clinic);
    if (!c) return null;
    const loc = c.location as { mapUrl?: string; address?: string } | undefined;
    return (
      loc?.mapUrl ??
      (loc?.address
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.name}, ${loc.address}`)}`
        : null)
    );
  });

  /** Cut-off for changes, from the doctor's private policy (via the Worker). */
  private readonly policy = resource({
    params: () => (this.canAct() ? this.id() : undefined),
    loader: ({ params }) => this.api.policy(params),
  });
  protected readonly cutoffKnown = computed(() => !!valueOf(this.policy));
  protected readonly cutoff = computed(() => valueOf(this.policy)?.cancelCutoffHours ?? 4);
  protected readonly canAct = computed(() =>
    ['HELD', 'REQUESTED', 'PAYMENT_SUBMITTED', 'CONFIRMED', 'RESCHEDULE_REQUESTED'].includes(
      this.a()?.status ?? '',
    ),
  );
  /** Today's queue (DOC-16): called in, or the doctor's running-late notice. */
  protected queueNote(a: Appointment): string | null {
    if (a.date !== this.today) return null;
    if (a.status === 'CHECKED_IN' && a.calledAt) return `${a.doctorName} will see you now.`;
    if (!['CONFIRMED', 'CHECKED_IN', 'RESCHEDULE_REQUESTED'].includes(a.status)) return null;
    const late = a.runningLate;
    if (!late) return null;
    return `${a.doctorName} is running about ${late.minutes} minutes late today. Sorry for the wait.`;
  }

  protected inTime(a: Appointment): boolean {
    return beforeCutoff(a, this.cutoff(), this.now());
  }

  // Countdown for the payment hold.
  private readonly now = signal(new Date());
  protected readonly remaining = computed(() => {
    const until = this.a()?.holdExpiresAt;
    if (!until) return null;
    const ms = new Date(until).getTime() - this.now().getTime();
    if (ms <= 0) return null;
    const m = Math.floor(ms / 60_000);
    const s = Math.floor((ms % 60_000) / 1000);
    return { text: `${m}:${String(s).padStart(2, '0')}`, low: ms < 5 * 60_000 };
  });

  protected utr = '';
  protected readonly proof = signal<File | null>(null);
  protected readonly payError = signal('');
  protected readonly busy = signal(false);

  // Patient reschedule picker.
  protected readonly picking = signal(false);
  protected readonly newDate = signal<string | null>(null);
  protected readonly newStart = signal<string | null>(null);
  protected readonly newDay = resource({
    params: () => {
      const a = this.a();
      const d = this.newDate();
      return this.picking() && a && d ? { a, d } : undefined;
    },
    loader: ({ params }) => this.api.daySlots(params.a.doctorId, params.a.location, params.d),
  });
  protected readonly newSlots = computed(() =>
    (valueOf(this.newDay)?.slots ?? []).map((s) => ({ start: s.start, available: s.available })),
  );

  constructor() {
    if (typeof window !== 'undefined') {
      const timer = setInterval(() => this.now.set(new Date()), 1000);
      inject(DestroyRef).onDestroy(() => clearInterval(timer));
    }
    effect(() => {
      const p = valueOf(this.pay);
      const l = this.link();
      if (!p) return;
      if (p.qrImageUrl) this.qr.set(p.qrImageUrl);
      else if (l) void qrDataUrl(l).then((url) => this.qr.set(url));
    });
  }

  protected eventLabel(to: string, from: string | null): string {
    if (from === to) return 'Updated';
    const labels: Record<string, string> = {
      HELD: 'Time held for payment',
      REQUESTED: 'Requested',
      PAYMENT_SUBMITTED: 'Payment sent for checking',
      CONFIRMED: from === 'RESCHEDULE_REQUESTED' ? 'Reschedule decided' : 'Confirmed',
      RESCHEDULE_REQUESTED: 'New time requested',
      CHECKED_IN: 'Checked in',
      COMPLETED: 'Completed',
      NO_SHOW: 'Marked as missed',
      REJECTED: 'Declined',
      CANCELLED: 'Cancelled',
      EXPIRED: 'Expired',
    };
    return labels[to] ?? to;
  }

  protected gcal(a: Appointment): string {
    return googleCalendarUrl(a, this.siteUrl);
  }
  protected saveIcs(a: Appointment): void {
    download(icsFile(a, this.siteUrl), `appointment-${a.date}.ics`);
  }

  protected async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.ok('Copied.');
    } catch {
      this.toast.ok(text);
    }
  }

  protected pickProof(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.payError.set('');
    if (file && !PAYMENT_PROOF_TYPES.includes(file.type)) {
      this.payError.set('Choose a JPEG, PNG or WebP image.');
      return;
    }
    if (file && file.size > MAX_PROOF_BYTES) {
      this.payError.set('The image must be 10 MB or smaller.');
      return;
    }
    this.proof.set(file);
  }

  protected async submitUtr(event: Event): Promise<void> {
    event.preventDefault();
    const utr = this.utr.replace(/\s/g, '');
    if (!UTR_RE.test(utr)) {
      this.payError.set('Enter the 12-digit UTR from your UPI app.');
      return;
    }
    this.payError.set('');
    this.busy.set(true);
    try {
      const file = this.proof();
      const proof = file ? (await this.api.uploadProof(this.id(), file)).id : null;
      await this.api.submitPayment(this.id(), utr, proof);
      this.toast.ok('Thank you. The doctor will confirm after checking the payment.');
      this.refresh();
    } catch (err) {
      this.payError.set(
        err instanceof ApiError ? err.message : 'Could not send. Please try again.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected async requestMove(): Promise<void> {
    const [date, start] = [this.newDate(), this.newStart()];
    if (!date || !start) return;
    await this.run(
      () => this.api.requestReschedule(this.id(), date, start),
      'Request sent. Your current time stays booked until the doctor decides.',
    );
    this.picking.set(false);
  }

  protected async cancel(): Promise<void> {
    const a = this.a();
    if (!a) return;
    const paid = a.payment.mode === 'upi' && !!a.payment.utr;
    const ok = await this.confirm.ask({
      title: a.status === 'HELD' ? 'Release this time?' : 'Cancel this appointment?',
      message: paid
        ? `The doctor will refund ₹${a.payment.amount} to you; they arrange refunds themselves.`
        : 'Someone else will be able to book this time.',
      confirmLabel: a.status === 'HELD' ? 'Release' : 'Cancel appointment',
      cancelLabel: 'Keep it',
      destructive: true,
    });
    if (ok) await this.run(() => this.api.cancel(this.id()), 'Cancelled.');
  }

  private async run(action: () => Promise<unknown>, done: string): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      this.toast.ok(done);
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(false);
      this.refresh();
    }
  }

  private refresh(): void {
    this.appt.reload();
    this.store.appointments.reload();
  }
}
