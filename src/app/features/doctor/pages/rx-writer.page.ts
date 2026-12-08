import {
  Component,
  computed,
  effect,
  inject,
  input,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import {
  LucideArrowDown,
  LucideArrowLeft,
  LucideArrowUp,
  LucidePlus,
  LucidePrinter,
  LucideX,
} from '@lucide/angular';
import { APP_ENVIRONMENT } from '../../../core/config/app-environment';
import {
  DoseTime,
  EXAM_LABELS,
  FormularyItem,
  RxContent,
  RxProtocol,
  TIME_LABELS,
  applyProtocol,
  canFinalize,
  cleanContent,
  emptyContent,
} from '../../../data/clinical/rx';
import { FirestoreData } from '../../../data/firestore-data';
import { Clinic } from '../../../data/models';
import { valueOf } from '../../../shared/resource-value';
import { RxSheet } from '../../../shared/print/rx-sheet';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { DoctorPrescriptions } from '../data/prescriptions';
import { DoctorWorkspace } from '../data/workspace';
import { WorkspaceGate } from '../ui/workspace-gate';

const EXAM_KEYS = Object.keys(EXAM_LABELS) as (keyof RxContent['exam'])[];
const TIMES = Object.entries(TIME_LABELS).map(([k, v]) => ({ key: k as DoseTime, label: v.en }));
const FREQUENCIES = ['1-0-1', '1-1-1', '1-0-0', '0-0-1', '0-1-0', '2-0-2', 'SOS'];

/**
 * DOC-22/23/25: the prescription writer. Form on the left, the printed page on
 * the right (on phones, a Form / Preview switch). Drafts save to Firestore; the
 * Worker issues them. An issued prescription opens read-only with Print and Amend.
 */
@Component({
  selector: 'app-doctor-rx-writer',
  imports: [
    WorkspaceGate,
    FormsModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatMenuModule,
    MatSelectModule,
    RouterLink,
    RxSheet,
    EmptyState,
    Skeleton,
    LucideArrowLeft,
    LucideArrowUp,
    LucideArrowDown,
    LucidePlus,
    LucidePrinter,
    LucideX,
  ],
  template: `
    <app-workspace-gate>
      @if (rx.isLoading() && !rx.hasValue()) {
        <app-skeleton label="Loading prescription" [rows]="6" />
      } @else if (rx.error() || !r()) {
        <app-empty-state framed tone="error" title="Prescription not found">
          <a matButton="outlined" routerLink="/doctor/patients">Patients</a>
        </app-empty-state>
      } @else {
        <div class="top">
          <a matButton [routerLink]="['/doctor/patients', r()!.patientId]">
            <svg lucideArrowLeft matButtonIcon [size]="16" aria-hidden="true"></svg
            >{{ r()!.patientName }}
          </a>
          <h1 class="m-0 text-2xl">
            {{
              final() ? 'Prescription' : r()!.supersedes ? 'Amend prescription' : 'New prescription'
            }}
          </h1>
          <span class="flex-1"></span>
          @if (!final()) {
            <mat-button-toggle-group
              class="phone-only"
              [value]="pane()"
              (change)="pane.set($event.value)"
              aria-label="Show"
            >
              <mat-button-toggle value="form">Form</mat-button-toggle>
              <mat-button-toggle value="preview">Preview</mat-button-toggle>
            </mat-button-toggle-group>
          }
        </div>

        @if (final()) {
          <div class="flex flex-wrap items-center gap-2">
            <a matButton="filled" [routerLink]="['/doctor/print/rx', r()!.id]" target="_blank">
              <svg lucidePrinter matButtonIcon [size]="16" aria-hidden="true"></svg>Print
            </a>
            @if (!r()!.supersededBy) {
              <button matButton="outlined" type="button" (click)="amend()" [disabled]="busy()">
                Amend
              </button>
            } @else {
              <a matButton="outlined" [routerLink]="['/doctor/rx', r()!.supersededBy]"
                >Open the newer version</a
              >
            }
            <span class="text-sm text-ink-soft">
              Issued · code {{ r()!.verifyCode
              }}{{ r()!.version > 1 ? ' · version ' + r()!.version : '' }}
            </span>
          </div>
          <div class="paper-wrap">
            <app-rx-sheet [rx]="r()!" [layout]="r()!.layout!" [siteUrl]="siteUrl" />
          </div>
        } @else {
          <div class="split" [attr.data-pane]="pane()">
            <form class="form" (input)="touch()" (submit)="$event.preventDefault()" novalidate>
              <div class="bar">
                <mat-form-field subscriptSizing="dynamic" class="place">
                  <mat-label>Letterhead</mat-label>
                  <mat-select
                    name="location"
                    [value]="location()"
                    (selectionChange)="setLocation($event.value)"
                  >
                    @for (p of places(); track p.id) {
                      <mat-option [value]="p.id">{{ p.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <button matButton="outlined" type="button" [matMenuTriggerFor]="tools">
                  Fill from…
                </button>
                <mat-menu #tools="matMenu">
                  <button mat-menu-item type="button" (click)="copyLast()">
                    Last prescription
                  </button>
                  @for (p of protocolList(); track p.id) {
                    <button mat-menu-item type="button" (click)="useProtocol(p)">
                      Protocol: {{ p.name }}
                    </button>
                  } @empty {
                    <button mat-menu-item type="button" disabled>No protocols saved yet</button>
                  }
                </mat-menu>
                <button matButton type="button" (click)="saveAsProtocol()">Save as protocol</button>
              </div>

              <fieldset>
                <legend>Complaints</legend>
                @for (x of f.complaints; track $index; let i = $index) {
                  <div class="row2">
                    <mat-form-field subscriptSizing="dynamic">
                      <mat-label>Complaint</mat-label>
                      <input matInput [name]="'cc' + i" [(ngModel)]="x.complaint" maxlength="200" />
                    </mat-form-field>
                    <mat-form-field subscriptSizing="dynamic" class="short">
                      <mat-label>Since</mat-label>
                      <input matInput [name]="'cd' + i" [(ngModel)]="x.duration" maxlength="60" />
                    </mat-form-field>
                    <button
                      matIconButton
                      type="button"
                      (click)="remove(f.complaints, i)"
                      aria-label="Remove complaint"
                    >
                      <svg lucideX [size]="18" aria-hidden="true"></svg>
                    </button>
                  </div>
                }
                <button
                  matButton
                  type="button"
                  class="add"
                  (click)="add(f.complaints, { complaint: '', duration: '' })"
                >
                  <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>Add complaint
                </button>
                <mat-form-field subscriptSizing="dynamic">
                  <mat-label>History</mat-label>
                  <textarea
                    matInput
                    name="history"
                    rows="2"
                    [(ngModel)]="f.history"
                    maxlength="2000"
                  ></textarea>
                </mat-form-field>
              </fieldset>

              <fieldset>
                <legend>Examination</legend>
                <div class="grid3">
                  @for (k of examKeys; track k) {
                    <mat-form-field subscriptSizing="dynamic">
                      <mat-label>{{ examLabels[k].en }}</mat-label>
                      <input matInput [name]="'ex-' + k" [(ngModel)]="f.exam[k]" maxlength="200" />
                    </mat-form-field>
                  }
                </div>
              </fieldset>

              <fieldset>
                <legend>Diagnosis</legend>
                <div class="grid2">
                  <mat-form-field subscriptSizing="dynamic">
                    <mat-label>Roga (Ayurvedic)</mat-label>
                    <input matInput name="roga" [(ngModel)]="f.diagnosis.roga" maxlength="300" />
                  </mat-form-field>
                  <mat-form-field subscriptSizing="dynamic">
                    <mat-label>Modern correlation (optional)</mat-label>
                    <input
                      matInput
                      name="modern"
                      [(ngModel)]="f.diagnosis.modern"
                      maxlength="300"
                    />
                  </mat-form-field>
                </div>
              </fieldset>

              <fieldset>
                <legend>Medicines (Aushadhi)</legend>
                @for (m of f.medicines; track $index; let i = $index) {
                  <div class="med">
                    <div class="med-head">
                      <span class="idx">{{ i + 1 }}</span>
                      <mat-form-field subscriptSizing="dynamic" class="flex-1">
                        <mat-label>Medicine</mat-label>
                        <input
                          matInput
                          [name]="'mn' + i"
                          [(ngModel)]="m.name"
                          maxlength="120"
                          [matAutocomplete]="medAuto"
                        />
                        <mat-autocomplete
                          #medAuto="matAutocomplete"
                          (optionSelected)="fillMedicine(i, $event.option.value)"
                        >
                          @for (o of suggestions(m.name); track o.id) {
                            <mat-option [value]="o"
                              >{{ o.name }}{{ o.form ? ' · ' + o.form : '' }}</mat-option
                            >
                          }
                        </mat-autocomplete>
                      </mat-form-field>
                      <button
                        matIconButton
                        type="button"
                        (click)="move(f.medicines, i, -1)"
                        [disabled]="i === 0"
                        aria-label="Move up"
                      >
                        <svg lucideArrowUp [size]="18" aria-hidden="true"></svg>
                      </button>
                      <button
                        matIconButton
                        type="button"
                        (click)="move(f.medicines, i, 1)"
                        [disabled]="i === f.medicines.length - 1"
                        aria-label="Move down"
                      >
                        <svg lucideArrowDown [size]="18" aria-hidden="true"></svg>
                      </button>
                      <button
                        matIconButton
                        type="button"
                        (click)="remove(f.medicines, i)"
                        aria-label="Remove medicine"
                      >
                        <svg lucideX [size]="18" aria-hidden="true"></svg>
                      </button>
                    </div>
                    <div class="grid3">
                      <mat-form-field subscriptSizing="dynamic">
                        <mat-label>Form</mat-label>
                        <input
                          matInput
                          [name]="'mf' + i"
                          [(ngModel)]="m.form"
                          maxlength="40"
                          placeholder="Vati, churna…"
                        />
                      </mat-form-field>
                      <mat-form-field subscriptSizing="dynamic">
                        <mat-label>Dose</mat-label>
                        <input matInput [name]="'md' + i" [(ngModel)]="m.dose" maxlength="60" />
                      </mat-form-field>
                      <mat-form-field subscriptSizing="dynamic">
                        <mat-label>How often</mat-label>
                        <input
                          matInput
                          [name]="'mq' + i"
                          [(ngModel)]="m.frequency"
                          maxlength="40"
                          [matAutocomplete]="freq"
                        />
                        <mat-autocomplete #freq="matAutocomplete" (optionSelected)="touch()">
                          @for (q of frequencies; track q) {
                            <mat-option [value]="q">{{ q }}</mat-option>
                          }
                        </mat-autocomplete>
                      </mat-form-field>
                      <mat-form-field subscriptSizing="dynamic">
                        <mat-label>When</mat-label>
                        <mat-select
                          [name]="'mt' + i"
                          [(ngModel)]="m.time"
                          (selectionChange)="touch()"
                        >
                          <mat-option value="">—</mat-option>
                          @for (t of times; track t.key) {
                            <mat-option [value]="t.key">{{ t.label }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field subscriptSizing="dynamic">
                        <mat-label>Anupana</mat-label>
                        <input matInput [name]="'ma' + i" [(ngModel)]="m.anupana" maxlength="80" />
                      </mat-form-field>
                      <mat-form-field subscriptSizing="dynamic">
                        <mat-label>Duration</mat-label>
                        <input matInput [name]="'mu' + i" [(ngModel)]="m.duration" maxlength="60" />
                      </mat-form-field>
                    </div>
                    <mat-form-field subscriptSizing="dynamic">
                      <mat-label>Notes</mat-label>
                      <input matInput [name]="'mo' + i" [(ngModel)]="m.notes" maxlength="200" />
                    </mat-form-field>
                  </div>
                }
                <button matButton type="button" class="add" (click)="addMedicine()">
                  <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>Add medicine
                </button>
              </fieldset>

              <fieldset>
                <legend>Therapies / Panchakarma</legend>
                @for (p of f.procedures; track $index; let i = $index) {
                  <div class="row3">
                    <mat-form-field subscriptSizing="dynamic">
                      <mat-label>Therapy</mat-label>
                      <input matInput [name]="'pn' + i" [(ngModel)]="p.name" maxlength="120" />
                    </mat-form-field>
                    <mat-form-field subscriptSizing="dynamic" class="short">
                      <mat-label>Sessions</mat-label>
                      <input matInput [name]="'ps' + i" [(ngModel)]="p.sessions" maxlength="40" />
                    </mat-form-field>
                    <mat-form-field subscriptSizing="dynamic">
                      <mat-label>Notes</mat-label>
                      <input matInput [name]="'po' + i" [(ngModel)]="p.notes" maxlength="200" />
                    </mat-form-field>
                    <button
                      matIconButton
                      type="button"
                      (click)="remove(f.procedures, i)"
                      aria-label="Remove therapy"
                    >
                      <svg lucideX [size]="18" aria-hidden="true"></svg>
                    </button>
                  </div>
                }
                <button
                  matButton
                  type="button"
                  class="add"
                  (click)="add(f.procedures, { name: '', sessions: '', notes: '' })"
                >
                  <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>Add therapy
                </button>
              </fieldset>

              <fieldset>
                <legend>Diet and lifestyle</legend>
                <div class="grid2">
                  <mat-form-field subscriptSizing="dynamic">
                    <mat-label>Pathya: take</mat-label>
                    <textarea
                      matInput
                      name="pathya"
                      rows="4"
                      [(ngModel)]="f.pathya"
                      maxlength="2000"
                    ></textarea>
                    <mat-hint>One per line.</mat-hint>
                  </mat-form-field>
                  <mat-form-field subscriptSizing="dynamic">
                    <mat-label>Apathya: avoid</mat-label>
                    <textarea
                      matInput
                      name="apathya"
                      rows="4"
                      [(ngModel)]="f.apathya"
                      maxlength="2000"
                    ></textarea>
                  </mat-form-field>
                </div>
                <mat-form-field subscriptSizing="dynamic">
                  <mat-label>Vihara / dinacharya, yoga, pranayama</mat-label>
                  <textarea
                    matInput
                    name="vihara"
                    rows="3"
                    [(ngModel)]="f.vihara"
                    maxlength="2000"
                  ></textarea>
                </mat-form-field>
              </fieldset>

              <fieldset>
                <legend>Tests and follow-up</legend>
                <mat-form-field subscriptSizing="dynamic">
                  <mat-label>Tests advised</mat-label>
                  <textarea
                    matInput
                    name="inv"
                    rows="2"
                    [(ngModel)]="f.investigations"
                    maxlength="1000"
                  ></textarea>
                  <mat-hint>One per line.</mat-hint>
                </mat-form-field>
                <div class="grid2">
                  <mat-form-field subscriptSizing="dynamic">
                    <mat-label>Follow-up date</mat-label>
                    <input
                      matInput
                      type="date"
                      name="fud"
                      [(ngModel)]="f.followUp.date"
                      [min]="r()!.date"
                    />
                  </mat-form-field>
                  <mat-form-field subscriptSizing="dynamic">
                    <mat-label>Follow-up note</mat-label>
                    <input matInput name="fun" [(ngModel)]="f.followUp.notes" maxlength="300" />
                  </mat-form-field>
                </div>
              </fieldset>

              <div class="actions">
                <span class="text-sm text-ink-soft" aria-live="polite">{{ status() }}</span>
                <span class="flex-1"></span>
                <button matButton="outlined" type="button" (click)="save()" [disabled]="busy()">
                  Save draft
                </button>
                <button matButton="filled" type="button" (click)="issue()" [disabled]="busy()">
                  {{ busy() ? 'Working…' : 'Issue prescription' }}
                </button>
              </div>
            </form>

            <aside class="preview" tabindex="0" aria-label="Print preview">
              @if (layout(); as l) {
                <div class="paper-wrap">
                  <app-rx-sheet [rx]="previewRx()" [layout]="l" [siteUrl]="siteUrl" />
                </div>
              } @else {
                <app-skeleton label="Loading letterhead" [rows]="6" />
              }
            </aside>
          </div>
        }
      }
    </app-workspace-gate>
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
      padding: 1.25rem 1rem 2rem;
    }
    @media (min-width: 768px) {
      :host {
        padding: 1.25rem 2rem 2rem;
      }
    }
    .top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
    }
    .split {
      display: grid;
      gap: 1.5rem;
      align-items: start;
    }
    /* Wide screens: form and page side by side, each scrolling on its own. */
    @media (min-width: 1200px) {
      .split {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        height: max(30rem, calc(100dvh - 11.5rem));
      }
      .form,
      .preview {
        height: 100%;
        overflow: auto;
        overscroll-behavior: contain;
      }
      .form {
        padding-right: 0.5rem;
      }
      .phone-only {
        display: none;
      }
    }
    @media (max-width: 1199px) {
      .split[data-pane='form'] .preview,
      .split[data-pane='preview'] .form {
        display: none;
      }
    }
    .form {
      display: grid;
      gap: 1rem;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .place {
      min-width: 14rem;
    }
    fieldset {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 1rem 1.25rem 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    legend {
      padding: 0 0.375rem;
      font-weight: 700;
      color: var(--app-olive-dark);
    }
    .grid2,
    .grid3 {
      display: grid;
      gap: 0.75rem;
    }
    @media (min-width: 640px) {
      .grid2 {
        grid-template-columns: 1fr 1fr;
      }
      .grid3 {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    .row2,
    .row3 {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .row2 > mat-form-field,
    .row3 > mat-form-field {
      flex: 1 1 12rem;
    }
    .row2 > .short,
    .row3 > .short {
      flex: 0 1 8rem;
    }
    .med {
      display: grid;
      gap: 0.5rem;
      padding-bottom: 0.75rem;
      border-bottom: 1px dashed var(--mat-sys-outline-variant);
    }
    .med-head {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }
    .idx {
      width: 1.75rem;
      font-weight: 700;
      color: var(--app-ink-soft);
    }
    .add {
      justify-self: start;
    }
    .actions {
      position: sticky;
      bottom: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: color-mix(in srgb, #fff 92%, transparent);
      backdrop-filter: blur(6px);
      z-index: 1;
    }
    .paper-wrap {
      padding: clamp(1rem, 3vw, 12mm);
      background: #fff;
      box-shadow: var(--app-shadow-1);
      border-radius: 4px;
    }
  `,
})
export class DoctorRxWriterPage {
  /** Route param. */
  readonly id = input.required<string>();

  private readonly rxs = inject(DoctorPrescriptions);
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly router = inject(Router);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(Toast);
  protected readonly siteUrl = inject(APP_ENVIRONMENT).siteUrl;

  protected readonly examKeys = EXAM_KEYS;
  protected readonly examLabels = EXAM_LABELS;
  protected readonly times = TIMES;
  protected readonly frequencies = FREQUENCIES;

  protected readonly rx = resource({
    params: () => this.id(),
    loader: ({ params }) => this.rxs.get(params),
  });
  protected readonly r = computed(() => valueOf(this.rx));
  protected readonly final = computed(() => this.r()?.status === 'final');

  /** The form's working copy (bound with ngModel); `rev` makes the preview follow it. */
  protected f: RxContent = emptyContent();
  private readonly rev = signal(0);
  private readonly savedRev = signal(0);
  protected readonly location = signal('');
  protected readonly pane = signal<'form' | 'preview'>('form');
  protected readonly busy = signal(false);

  private readonly formulary = resource({ loader: () => this.rxs.medicines() });
  private readonly protocols = resource({ loader: () => this.rxs.protocols() });
  protected readonly protocolList = computed<RxProtocol[]>(() => valueOf(this.protocols) ?? []);
  private readonly clinics = resource({ loader: () => this.data.cachedList<Clinic>('clinics') });

  protected readonly places = computed(() => {
    const p = valueOf(this.ws.profile);
    const names = new Map((valueOf(this.clinics) ?? []).map((c) => [c.id, c.name]));
    const list = (p?.clinicIds ?? []).map((id) => ({ id, name: names.get(id) ?? 'Clinic' }));
    list.push({ id: 'online', name: 'Online consultation' });
    return list;
  });

  private readonly template = resource({
    // Waits for the profile: the letterhead is built from it when none is saved.
    params: () =>
      this.r() && !this.final() && this.location() && valueOf(this.ws.profile)
        ? this.location()
        : undefined,
    loader: ({ params }) => this.rxs.template(params),
  });
  protected readonly layout = computed(() => valueOf(this.template)?.template);

  protected readonly previewRx = computed(() => {
    this.rev();
    const r = this.r()!;
    return { ...r, content: cleanContent(this.f) };
  });

  protected readonly status = computed(() =>
    this.rev() === this.savedRev() ? 'All changes saved' : 'Unsaved changes',
  );

  constructor() {
    // Load the draft into the form once per prescription.
    effect(() => {
      const r = this.r();
      if (!r) return;
      untracked(() => {
        this.f = structuredClone(cleanContent(r.content));
        this.location.set(r.location);
        this.rev.set(0);
        this.savedRev.set(0);
      });
    });
  }

  protected touch(): void {
    this.rev.update((n) => n + 1);
  }

  protected add<T>(list: T[], row: T): void {
    list.push(row);
    this.touch();
  }
  protected remove<T>(list: T[], i: number): void {
    list.splice(i, 1);
    this.touch();
  }
  protected move<T>(list: T[], i: number, by: number): void {
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.touch();
  }

  protected addMedicine(): void {
    this.add(this.f.medicines, {
      name: '',
      form: '',
      dose: '',
      frequency: '',
      time: '',
      anupana: '',
      duration: '',
      notes: '',
    });
  }

  protected suggestions(typed: string): FormularyItem[] {
    const q = (typed ?? '').trim().toLowerCase();
    const all = valueOf(this.formulary) ?? [];
    return (q ? all.filter((m) => m.name.toLowerCase().includes(q)) : all).slice(0, 8);
  }

  /** Picking a saved medicine fills its usual dosing (only the empty fields). */
  protected fillMedicine(i: number, o: FormularyItem): void {
    const m = this.f.medicines[i];
    const { id: _id, ...defaults } = o;
    void _id;
    this.f.medicines[i] = {
      ...defaults,
      ...Object.fromEntries(Object.entries(m).filter(([k, v]) => v && k !== 'name')),
      name: o.name,
    };
    this.touch();
  }

  protected setLocation(id: string): void {
    this.location.set(id);
    this.touch();
  }

  protected async copyLast(): Promise<void> {
    const r = this.r()!;
    const last = (await this.rxs.forPatient(r.patientId)).find(
      (x) => x.status === 'final' && x.id !== r.id && !x.supersededBy,
    );
    if (!last) return this.toast.ok('No earlier prescription for this patient.');
    if (
      (this.f.medicines.length || this.f.diagnosis.roga) &&
      !(await this.confirm.ask({
        title: 'Replace with the last prescription?',
        message: `Diagnosis, medicines, therapies and advice from ${last.date} replace what is here. Complaints and examination stay.`,
        confirmLabel: 'Replace',
      }))
    )
      return;
    const c = structuredClone(cleanContent(last.content));
    this.f = {
      ...this.f,
      diagnosis: c.diagnosis,
      medicines: c.medicines,
      procedures: c.procedures,
      pathya: c.pathya,
      apathya: c.apathya,
      vihara: c.vihara,
      investigations: c.investigations,
    };
    this.touch();
  }

  protected useProtocol(p: RxProtocol): void {
    this.f = structuredClone(applyProtocol(cleanContent(this.f), p));
    this.touch();
  }

  protected async saveAsProtocol(): Promise<void> {
    const c = cleanContent(this.f);
    if (!c.medicines.length && !c.procedures.length)
      return this.toast.ok('Add medicines or therapies first.');
    const name = window
      .prompt('Name this protocol (e.g. Amlapitta)', c.diagnosis.roga ?? '')
      ?.trim();
    if (!name) return;
    try {
      await this.rxs.saveProtocol({
        name: name.slice(0, 80),
        medicines: c.medicines,
        procedures: c.procedures,
        pathya: c.pathya,
        apathya: c.apathya,
        vihara: c.vihara,
        investigations: c.investigations,
      });
      this.protocols.reload();
      this.toast.ok(`Saved “${name}”. Use it from “Fill from…”.`);
    } catch (err) {
      this.toast.error(err, 'The protocol could not be saved.');
    }
  }

  protected async save(quiet = false): Promise<boolean> {
    const r = this.r()!;
    const rev = this.rev();
    this.busy.set(true);
    try {
      const place = this.places().find((p) => p.id === this.location());
      await this.rxs.saveDraft(r.id, {
        content: cleanContent(this.f),
        location: this.location(),
        locationName: place?.name ?? r.locationName,
      });
      this.savedRev.set(rev);
      if (!quiet) this.toast.ok('Draft saved.');
      return true;
    } catch (err) {
      this.toast.error(err, 'The draft could not be saved.');
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  protected async issue(): Promise<void> {
    const c = cleanContent(this.f);
    if (!canFinalize(c))
      return this.toast.ok('Add a diagnosis, a medicine or a therapy before issuing.');
    const r = this.r()!;
    const ok = await this.confirm.ask({
      title: 'Issue this prescription?',
      message: r.supersedes
        ? 'It replaces the earlier version, which will show as replaced. It cannot be edited after issuing; the patient can view and print it.'
        : 'It cannot be edited after issuing (you can amend it, which issues a new version). The patient can view and print it.',
      confirmLabel: 'Issue',
    });
    if (!ok || !(await this.save(true))) return;
    this.busy.set(true);
    try {
      const res = await this.rxs.finalize(r.id);
      this.rxs.learnMedicines(c.medicines).then(
        (n) => n && this.formulary.reload(),
        () => undefined,
      );
      this.toast.ok(`Issued. Verify code ${res.verifyCode}.`);
      this.rx.reload();
    } catch (err) {
      this.toast.error(err, 'The prescription could not be issued.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async amend(): Promise<void> {
    const r = this.r()!;
    this.busy.set(true);
    try {
      const id = await this.rxs.amend(r);
      await this.router.navigate(['/doctor/rx', id]);
    } catch (err) {
      this.toast.error(err, 'Could not start an amendment.');
    } finally {
      this.busy.set(false);
    }
  }
}
