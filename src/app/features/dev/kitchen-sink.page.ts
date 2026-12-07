import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Meta } from '@angular/platform-browser';
import { RevealDirective } from '../../shared/motion/reveal.directive';
import { addDays, todayIst } from '../../shared/time/ist';
import { Confirm } from '../../shared/ui/confirm-dialog';
import { DateStrip } from '../../shared/ui/date-strip';
import { EmptyState } from '../../shared/ui/empty-state';
import { ResponsiveImage } from '../../shared/ui/responsive-image';
import { SectionHeading } from '../../shared/ui/section-heading';
import { Skeleton } from '../../shared/ui/skeleton';
import { AppointmentStatus, STATUS_META, StatusChip } from '../../shared/ui/status-chip';
import { TimeSlot, TimeSlotPicker } from '../../shared/ui/time-slot-picker';

/**
 * Design-system review page (P2 exit criterion). Not linked, not indexed,
 * client-rendered only. Remove or gate at cutover (P10).
 */
@Component({
  selector: 'app-kitchen-sink-page',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatSnackBarModule,
    RevealDirective,
    DateStrip,
    EmptyState,
    ResponsiveImage,
    SectionHeading,
    Skeleton,
    StatusChip,
    TimeSlotPicker,
  ],
  template: `
    <div class="mx-auto grid max-w-6xl gap-16 px-4 py-10">
      <header class="grid gap-2">
        <p class="text-sm font-bold uppercase tracking-widest text-gold-text">Design system · P2</p>
        <h1 class="font-display text-5xl italic text-olive-dark">Kitchen sink</h1>
        <p class="text-ink-soft">Every shared building block, on the brand theme.</p>
      </header>

      <section appReveal>
        <app-section-heading
          eyebrow="Typography"
          title="Healing rooted in tradition"
          subtitle="Cormorant Garamond headings with Lato body text. Gujarati and Hindi use Noto."
        />
        <div class="grid gap-3 md:grid-cols-3">
          <p>English: Take one tablet twice daily after food with warm water.</p>
          <p lang="gu">ગુજરાતી: ભોજન પછી દિવસમાં બે વાર ગરમ પાણી સાથે એક ગોળી લો.</p>
          <p lang="hi">हिन्दी: भोजन के बाद दिन में दो बार गुनगुने पानी के साथ एक गोली लें।</p>
        </div>
      </section>

      <section appReveal class="grid gap-4">
        <app-section-heading eyebrow="Colour" title="Palette" />
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          @for (swatch of swatches; track swatch.name) {
            <div class="overflow-hidden rounded-md shadow-soft">
              <div class="h-16" [style.background]="swatch.value"></div>
              <p class="bg-white p-2 text-sm">{{ swatch.name }}</p>
            </div>
          }
        </div>
      </section>

      <section appReveal class="grid gap-4">
        <app-section-heading eyebrow="Actions" title="Buttons" />
        <div class="flex flex-wrap justify-center gap-3">
          <button matButton="filled">Book appointment</button>
          <button matButton="tonal">Reschedule</button>
          <button matButton="outlined">View prescription</button>
          <button matButton>Cancel</button>
          <button matButton="filled" disabled>Disabled</button>
          <button matButton="outlined" (click)="confirmDelete()">Open confirm dialog</button>
          <button matButton (click)="toast()">Show snackbar</button>
        </div>
        @if (lastConfirm(); as answer) {
          <p class="text-center text-sm">Dialog answered: {{ answer }}</p>
        }
      </section>

      <section appReveal class="grid gap-4">
        <app-section-heading eyebrow="Forms" title="Inputs" />
        <div class="grid gap-4 md:grid-cols-3">
          <mat-form-field appearance="outline">
            <mat-label>Full name</mat-label>
            <input matInput placeholder="e.g. Asha Patel" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Clinic</mat-label>
            <mat-select>
              <mat-option value="rajkot">Rajkot</mat-option>
              <mat-option value="online">Online consultation</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-slide-toggle>Accept pay-at-clinic</mat-slide-toggle>
        </div>
      </section>

      <section appReveal class="grid gap-4">
        <app-section-heading eyebrow="Booking" title="Date & time pickers" />
        <app-date-strip [start]="today" [count]="14" [isDisabled]="isSunday" [(selected)]="day" />
        <app-time-slot-picker [slots]="slots" [(selected)]="time" />
        <p class="text-sm">Selected: {{ day() ?? '—' }} · {{ time() ?? '—' }}</p>
      </section>

      <section appReveal class="grid gap-4">
        <app-section-heading eyebrow="Status" title="Appointment states" />
        <div class="flex flex-wrap justify-center gap-2">
          @for (status of statuses; track status) {
            <app-status-chip [status]="status" />
          }
        </div>
      </section>

      <section appReveal class="grid gap-6 md:grid-cols-3">
        <mat-card appearance="outlined">
          <mat-card-header><mat-card-title>Loading</mat-card-title></mat-card-header>
          <mat-card-content><app-skeleton [rows]="4" /></mat-card-content>
        </mat-card>
        <mat-card appearance="outlined">
          <app-empty-state
            title="No appointments yet"
            message="Book your first consultation in under a minute."
          >
            <button matButton="filled">Book now</button>
          </app-empty-state>
        </mat-card>
        <mat-card appearance="outlined">
          <app-empty-state
            tone="error"
            title="Couldn't load"
            message="Please check your connection and try again."
          />
        </mat-card>
      </section>

      <section appReveal class="grid gap-4">
        <app-section-heading
          eyebrow="Media"
          title="Optimized images"
          subtitle="AVIF/WebP, responsive widths, no layout shift."
        />
        <div class="grid gap-4 sm:grid-cols-3">
          <app-image
            class="aspect-[4/3] overflow-hidden rounded-lg"
            name="panchakarma"
            alt="Panchakarma therapy"
            sizes="(min-width: 640px) 33vw, 100vw"
          />
          <app-image
            class="aspect-[4/3] overflow-hidden rounded-lg"
            name="liver"
            alt="Liver care"
            sizes="(min-width: 640px) 33vw, 100vw"
          />
          <app-image
            class="aspect-[4/3] overflow-hidden rounded-lg"
            name="bone"
            alt="Bone and joint care"
            sizes="(min-width: 640px) 33vw, 100vw"
          />
        </div>
      </section>
    </div>
  `,
})
export class KitchenSinkPage {
  private readonly confirm = inject(Confirm);
  private readonly snack = inject(MatSnackBar);

  protected readonly today = todayIst();
  protected readonly day = signal<string | null>(addDays(this.today, 1));
  protected readonly time = signal<string | null>(null);
  protected readonly lastConfirm = signal<string | null>(null);
  protected readonly statuses = Object.keys(STATUS_META) as AppointmentStatus[];
  protected readonly isSunday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() === 0;
  protected readonly slots: TimeSlot[] = [
    { start: '10:00', available: true },
    { start: '10:30', available: false },
    { start: '11:00', available: true },
    { start: '11:30', available: true },
    { start: '17:00', available: true },
    { start: '17:30', available: false },
    { start: '18:00', available: true },
  ];
  protected readonly swatches = [
    { name: 'Olive (primary)', value: 'var(--app-olive)' },
    { name: 'Olive dark', value: 'var(--app-olive-dark)' },
    { name: 'Sand', value: 'var(--app-sand)' },
    { name: 'Sand light', value: 'var(--app-sand-light)' },
    { name: 'Cream (surface)', value: 'var(--app-cream)' },
    { name: 'Gold (accent)', value: 'var(--app-gold)' },
    { name: 'Ink (text)', value: 'var(--app-ink)' },
    { name: 'M3 primary container', value: 'var(--mat-sys-primary-container)' },
  ];

  constructor() {
    inject(Meta).updateTag({ name: 'robots', content: 'noindex' });
  }

  async confirmDelete(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Cancel appointment?',
      message: 'The slot will be released. Refunds are handled by the doctor.',
      confirmLabel: 'Cancel appointment',
      cancelLabel: 'Keep it',
      destructive: true,
    });
    this.lastConfirm.set(ok ? 'confirmed' : 'kept');
  }

  toast(): void {
    this.snack.open('Appointment confirmed', 'Close', { duration: 3000 });
  }
}
