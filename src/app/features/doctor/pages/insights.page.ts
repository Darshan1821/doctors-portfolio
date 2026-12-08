import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import {
  RANGE_WEEKS,
  RangeWeeks,
  WeekBar,
  periodDays,
  ratingSummary,
  rxTops,
  summarise,
  weekBars,
} from '../../../data/booking/analytics';
import { dayLabel } from '../../../data/booking/booking-ui';
import { Appointment, CONSULT_TYPES, ConsultType } from '../../../data/booking/types';
import { VisitFeedback } from '../../../data/engagement/feedback';
import { FirestoreData } from '../../../data/firestore-data';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { DoctorBookings } from '../data/bookings';
import { DoctorPrescriptions } from '../data/prescriptions';
import { DoctorWorkspace } from '../data/workspace';

interface Loaded {
  days: string[];
  appts: Appointment[];
  rx: Awaited<ReturnType<DoctorPrescriptions['onDays']>>;
  feedback: VisitFeedback[];
}

const TYPES = Object.keys(CONSULT_TYPES) as ConsultType[];

/** DOC-42: the practice at a glance. Loaded once per range; nothing is stored. */
@Component({
  selector: 'app-doctor-insights',
  imports: [PortalPage, MatButtonModule, MatButtonToggleModule, EmptyState, Skeleton],
  template: `
    <app-portal-page
      title="Insights"
      description="Your visits, patients and ratings over recent weeks. Counted from your appointments, issued prescriptions and feedback."
    >
      <mat-button-toggle-group
        class="justify-self-start"
        aria-label="Period"
        hideSingleSelectionIndicator
        [value]="weeks()"
        (change)="weeks.set($event.value)"
      >
        @for (w of ranges; track w) {
          <mat-button-toggle [value]="w">{{ w }} weeks</mat-button-toggle>
        }
      </mat-button-toggle-group>

      @if (data.isLoading() && !data.hasValue()) {
        <app-skeleton label="Loading insights" [rows]="6" />
      } @else if (data.error()) {
        <app-empty-state framed tone="error" title="Insights could not be loaded">
          <button matButton="outlined" type="button" (click)="data.reload()">Retry</button>
        </app-empty-state>
      } @else {
        @let s = summary();
        @let r = rating();
        <dl class="tiles" [attr.aria-busy]="data.isLoading()">
          <div class="tile main">
            <dt>Visits done</dt>
            <dd>{{ s.completed }}</dd>
            <dd class="sub">
              {{ s.patients }} {{ s.patients === 1 ? 'patient' : 'patients' }} ·
              {{ s.booked }} booked
            </dd>
          </div>
          <div class="tile">
            <dt>No-show rate</dt>
            <dd>{{ s.noShowRate === null ? '–' : pct(s.noShowRate) }}</dd>
            <dd class="sub">{{ s.noShow }} of {{ s.completed + s.noShow }} due visits</dd>
          </div>
          <div class="tile">
            <dt>Cancelled</dt>
            <dd>{{ s.cancelled }}</dd>
          </div>
          <div class="tile">
            <dt>Average rating</dt>
            <dd>{{ r.average === null ? '–' : r.average + ' / 5' }}</dd>
            <dd class="sub">{{ r.count }} {{ r.count === 1 ? 'review' : 'reviews' }}</dd>
          </div>
        </dl>

        <section class="card" aria-labelledby="weeks-h">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="weeks-h" class="m-0 text-lg">Visits done per week</h2>
            <button matButton type="button" (click)="table.set(!table())">
              {{ table() ? 'Show chart' : 'Show as table' }}
            </button>
          </div>
          @if (table()) {
            <div class="overflow-x-auto">
              <table class="table">
                <thead>
                  <tr>
                    <th scope="col">Week of</th>
                    <th scope="col" class="num">Done</th>
                    <th scope="col" class="num">No-show</th>
                    <th scope="col" class="num">Cancelled</th>
                    <th scope="col" class="num">Open</th>
                  </tr>
                </thead>
                <tbody>
                  @for (w of weeksData(); track w.start) {
                    <tr>
                      <td>{{ day(w.start) }}</td>
                      <td class="num">{{ w.completed }}</td>
                      <td class="num">{{ w.noShow }}</td>
                      <td class="num">{{ w.cancelled }}</td>
                      <td class="num">{{ w.open }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            @let w = shown();
            <p class="readout m-0" aria-live="polite">
              <strong>Week of {{ day(w.start) }}:</strong> {{ w.completed }} done ·
              {{ w.noShow }} no-show · {{ w.cancelled }} cancelled
              @if (w.open) {
                · {{ w.open }} still open
              }
            </p>
            <div class="chart" role="group" aria-label="Visits done per week">
              @for (b of weeksData(); track b.start; let i = $index) {
                <button
                  type="button"
                  class="col"
                  [class.on]="i === shownIndex()"
                  [attr.aria-label]="'Week of ' + day(b.start) + ': ' + b.completed + ' done'"
                  (mouseenter)="hover.set(i)"
                  (focus)="hover.set(i)"
                  (mouseleave)="hover.set(null)"
                  (blur)="hover.set(null)"
                >
                  <span class="bar" [style.height.%]="height(b)"></span>
                </button>
              }
            </div>
            <div class="axis" aria-hidden="true">
              <span>{{ day(weeksData()[0].start) }}</span>
              <span>This week</span>
            </div>
          }
        </section>

        <div class="grid gap-4 md:grid-cols-2">
          <section class="card" aria-labelledby="mix-h">
            <h2 id="mix-h" class="m-0 text-lg">Kind of visit</h2>
            <ul class="bars">
              @for (t of types; track t) {
                <li>
                  <span class="lbl">{{ typeLabel[t] }}</span>
                  <span class="track"
                    ><span [style.width.%]="share(s.byType[t], s.booked)"></span
                  ></span>
                  <span class="val">{{ s.byType[t] }}</span>
                </li>
              }
              <li class="gap">
                <span class="lbl">Walk-in</span>
                <span class="track"><span [style.width.%]="share(s.walkIn, s.booked)"></span></span>
                <span class="val">{{ s.walkIn }}</span>
              </li>
              <li>
                <span class="lbl">Booked online</span>
                <span class="track"><span [style.width.%]="share(s.online, s.booked)"></span></span>
                <span class="val">{{ s.online }}</span>
              </li>
            </ul>
            @if (s.byPlace.length > 1) {
              <h3 class="m-0 text-base">By place</h3>
              <ul class="bars">
                @for (p of s.byPlace; track p.label) {
                  <li>
                    <span class="lbl">{{ p.label }}</span>
                    <span class="track"
                      ><span [style.width.%]="share(p.count, s.booked)"></span
                    ></span>
                    <span class="val">{{ p.count }}</span>
                  </li>
                }
              </ul>
            }
          </section>

          <section class="card" aria-labelledby="top-h">
            <h2 id="top-h" class="m-0 text-lg">Top treatments</h2>
            @let t = tops();
            <p class="m-0 text-sm text-ink-soft">From {{ t.issued }} issued prescriptions.</p>
            @for (
              g of [
                { name: 'Diagnoses', rows: t.diagnoses },
                { name: 'Therapies', rows: t.therapies },
              ];
              track g.name
            ) {
              <h3 class="m-0 text-base">{{ g.name }}</h3>
              @if (g.rows.length) {
                <ul class="bars">
                  @for (x of g.rows; track x.label) {
                    <li>
                      <span class="lbl">{{ x.label }}</span>
                      <span class="track"
                        ><span [style.width.%]="share(x.count, g.rows[0].count)"></span
                      ></span>
                      <span class="val">{{ x.count }}</span>
                    </li>
                  }
                </ul>
              } @else {
                <p class="m-0 text-sm text-ink-soft">None recorded in this period.</p>
              }
            }
          </section>
        </div>
      }
    </app-portal-page>
  `,
  styles: `
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: 0.75rem;
      margin: 0;
    }
    .tile,
    .card {
      display: grid;
      align-content: start;
      padding: 1rem 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .tile {
      gap: 0.125rem;
    }
    .card {
      gap: 0.75rem;
      padding: 1.25rem;
    }
    .tile dt {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--app-ink-soft);
    }
    .tile dd {
      margin: 0;
    }
    .tile dd:not(.sub) {
      font-size: 1.5rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .tile.main {
      background: color-mix(in srgb, var(--app-olive) 9%, #fff);
    }
    .sub,
    .axis {
      font-size: 0.8125rem;
      color: var(--app-ink-soft);
    }
    .readout {
      min-height: 1.5rem;
      font-variant-numeric: tabular-nums;
    }
    .chart {
      display: flex;
      align-items: stretch;
      gap: 2px;
      height: 11rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .col {
      flex: 1;
      display: flex;
      align-items: flex-end;
      min-width: 0;
      padding: 0;
      border: 0;
      background: none;
      cursor: default;
      border-radius: 4px 4px 0 0;
    }
    .col.on {
      background: color-mix(in srgb, var(--app-olive) 8%, transparent);
    }
    .col:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
    }
    .bar {
      display: block;
      width: 100%;
      max-width: 2.5rem;
      margin: 0 auto;
      min-height: 2px;
      border-radius: 4px 4px 0 0;
      background: var(--app-olive);
    }
    .axis {
      display: flex;
      justify-content: space-between;
    }
    .bars {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .bars li {
      display: grid;
      grid-template-columns: minmax(6rem, 10rem) 1fr 2.5rem;
      align-items: center;
      gap: 0.75rem;
    }
    .bars li.gap {
      margin-top: 0.5rem;
    }
    .lbl {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .track {
      height: 0.5rem;
      border-radius: 4px;
      background: var(--app-sand-light);
      overflow: hidden;
    }
    .track span {
      display: block;
      height: 100%;
      border-radius: 4px;
      background: var(--app-olive);
    }
    .val,
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .table {
      width: 100%;
      border-collapse: collapse;
    }
    .table th,
    .table td {
      padding: 0.5rem 0.75rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      text-align: left;
    }
    .table .num {
      text-align: right;
    }
  `,
})
export class DoctorInsightsPage {
  private readonly bookings = inject(DoctorBookings);
  private readonly prescriptions = inject(DoctorPrescriptions);
  private readonly store = inject(FirestoreData);
  private readonly ws = inject(DoctorWorkspace);

  protected readonly ranges = RANGE_WEEKS;
  protected readonly types = TYPES;
  protected readonly typeLabel = CONSULT_TYPES;
  protected readonly day = (d: string) => dayLabel(d, { weekday: undefined });
  protected readonly weeks = signal<RangeWeeks>(12);
  protected readonly table = signal(false);
  protected readonly hover = signal<number | null>(null);

  protected readonly data = resource({
    params: () => (this.ws.uid() ? { uid: this.ws.uid()!, weeks: this.weeks() } : undefined),
    loader: async ({ params }): Promise<Loaded> => {
      const days = periodDays(todayIst(), params.weeks);
      const [appts, rx, feedback] = await Promise.all([
        this.bookings.onDays(days),
        this.prescriptions.onDays(days),
        this.store.list<VisitFeedback>('feedback', {
          where: [['doctorUid', '==', params.uid]],
          limit: 300,
        }),
      ]);
      return { days, appts, rx, feedback };
    },
  });

  private readonly loaded = computed(() => valueOf(this.data));
  protected readonly summary = computed(() => summarise(this.loaded()?.appts ?? []));
  protected readonly weeksData = computed(() => {
    const d = this.loaded();
    return d ? weekBars(d.days, d.appts) : [];
  });
  protected readonly tops = computed(() => rxTops(this.loaded()?.rx ?? []));
  protected readonly rating = computed(() => {
    const d = this.loaded();
    return d ? ratingSummary(d.feedback, d.days) : { count: 0, average: null };
  });

  /** The hovered or focused week, else the latest. */
  protected readonly shownIndex = computed(() => this.hover() ?? this.weeksData().length - 1);
  protected readonly shown = computed(() => this.weeksData()[this.shownIndex()]);
  private readonly max = computed(() => Math.max(1, ...this.weeksData().map((w) => w.completed)));

  protected height(w: WeekBar): number {
    return (w.completed / this.max()) * 100;
  }

  protected share(n: number, of: number): number {
    return of ? (n / of) * 100 : 0;
  }

  protected pct(x: number): string {
    return `${Math.round(x * 100)}%`;
  }
}
