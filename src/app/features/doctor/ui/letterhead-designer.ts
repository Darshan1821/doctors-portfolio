import { Component, computed, effect, inject, resource, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { LucideArrowDown, LucideArrowUp } from '@lucide/angular';
import { APP_ENVIRONMENT } from '../../../core/config/app-environment';
import {
  RxColumn,
  RxLanguage,
  RxSection,
  RxTemplate,
  SAMPLE_CONTENT,
  SECTION_LABELS,
  WORDS,
  defaultTemplate,
} from '../../../data/clinical/rx';
import { FirestoreData } from '../../../data/firestore-data';
import { Clinic } from '../../../data/models';
import { valueOf } from '../../../shared/resource-value';
import { RxSheet, RxSheetData } from '../../../shared/print/rx-sheet';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { ImageField } from '../../../shared/ui/image-field';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { todayIst } from '../../../shared/time/ist';
import { DoctorPrescriptions } from '../data/prescriptions';
import { DoctorWorkspace } from '../data/workspace';

const LANGUAGES: { value: RxLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'gu', label: 'ગુજરાતી (Gujarati)' },
  { value: 'hi', label: 'हिन्दी (Hindi)' },
  { value: 'en+gu', label: 'English + ગુજરાતી' },
  { value: 'en+hi', label: 'English + हिन्दी' },
];
const COLUMNS: RxColumn[] = ['dose', 'frequency', 'time', 'anupana', 'duration', 'notes'];

/**
 * DOC-24 (§8.5): one letterhead per clinic (and online). Changes show live on a
 * sample prescription; saving creates a new version, and prescriptions already
 * issued keep the copy they were printed with.
 */
@Component({
  selector: 'app-letterhead-designer',
  imports: [
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    ImageField,
    RxSheet,
    Skeleton,
    LucideArrowUp,
    LucideArrowDown,
  ],
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <mat-form-field subscriptSizing="dynamic" class="min-w-56">
        <mat-label>Letterhead for</mat-label>
        <mat-select [value]="location()" (selectionChange)="pick($event.value)">
          @for (p of places(); track p.id) {
            <mat-option [value]="p.id">{{ p.name }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <span class="text-sm text-ink-soft">
        @if (loaded()?.saved) {
          Version {{ t()?.version }}
        } @else {
          Not saved yet: built from your profile and the clinic
        }
      </span>
    </div>

    @if (!t()) {
      <app-skeleton label="Loading letterhead" [rows]="6" />
    } @else {
      <div class="split">
        <form class="form" (input)="touch()" (submit)="save($event)" novalidate>
          <fieldset>
            <legend>Page</legend>
            <div class="grid2">
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Paper</mat-label>
                <mat-select name="paper" [(ngModel)]="t()!.paper" (selectionChange)="touch()">
                  <mat-option value="A4">A4</mat-option>
                  <mat-option value="A5">A5</mat-option>
                </mat-select>
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Labels in</mat-label>
                <mat-select name="lang" [(ngModel)]="t()!.language" (selectionChange)="touch()">
                  @for (l of languages; track l.value) {
                    <mat-option [value]="l.value">{{ l.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Margin (mm)</mat-label>
                <input
                  matInput
                  type="number"
                  name="margin"
                  min="5"
                  max="30"
                  [(ngModel)]="t()!.marginMm"
                />
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Text size (pt)</mat-label>
                <input
                  matInput
                  type="number"
                  name="font"
                  min="8"
                  max="14"
                  step="0.5"
                  [(ngModel)]="t()!.fontPt"
                />
              </mat-form-field>
            </div>
            <div class="flex flex-wrap items-center gap-4">
              <label class="flex items-center gap-2">
                <span>Accent colour</span>
                <input type="color" name="accent" [(ngModel)]="t()!.accent" class="swatch" />
              </label>
              <mat-button-toggle-group
                name="layout"
                [(ngModel)]="t()!.headerLayout"
                (change)="touch()"
                aria-label="Header layout"
              >
                <mat-button-toggle value="split">Doctor | Clinic</mat-button-toggle>
                <mat-button-toggle value="left">Stacked</mat-button-toggle>
                <mat-button-toggle value="centre">Centred</mat-button-toggle>
              </mat-button-toggle-group>
            </div>
          </fieldset>

          <fieldset>
            <legend>Header</legend>
            <app-image-field
              label="Clinic logo"
              target="letterhead"
              hint="Optional. PNG with a transparent background prints best."
              [(url)]="logo"
            />
            <div class="grid2">
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Clinic name</mat-label>
                <input matInput name="cn" [(ngModel)]="t()!.header.clinicName" maxlength="100" />
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Phone</mat-label>
                <input matInput name="ph" [(ngModel)]="t()!.header.phone" maxlength="60" />
              </mat-form-field>
            </div>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Address</mat-label>
              <input matInput name="ad" [(ngModel)]="t()!.header.address" maxlength="200" />
            </mat-form-field>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Timings</mat-label>
              <input matInput name="ti" [(ngModel)]="t()!.header.timings" maxlength="120" />
            </mat-form-field>
            <div class="grid2">
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Doctor's name</mat-label>
                <input matInput name="dn" [(ngModel)]="t()!.header.doctorName" maxlength="100" />
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Qualifications</mat-label>
                <input
                  matInput
                  name="dq"
                  [(ngModel)]="t()!.header.qualifications"
                  maxlength="150"
                />
              </mat-form-field>
            </div>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Registration</mat-label>
              <input
                matInput
                name="dr"
                [(ngModel)]="t()!.header.registration"
                maxlength="120"
                placeholder="Reg. No. 12345, Gujarat Board of Ayurvedic & Unani Systems of Medicine"
              />
              <mat-hint>Required on prescriptions: number and council.</mat-hint>
            </mat-form-field>
          </fieldset>

          <fieldset>
            <legend>Sections</legend>
            <p class="m-0 text-sm text-ink-soft">
              Order and visibility. Empty sections never print.
            </p>
            <ul class="sections">
              @for (s of t()!.sections; track s.key; let i = $index) {
                <li>
                  <mat-checkbox [name]="'s-' + s.key" [(ngModel)]="s.show" (change)="touch()">
                    {{ sectionLabel(s.key) }}
                  </mat-checkbox>
                  <span class="flex-1"></span>
                  <button
                    matIconButton
                    type="button"
                    (click)="move(i, -1)"
                    [disabled]="i === 0"
                    [attr.aria-label]="'Move ' + sectionLabel(s.key) + ' up'"
                  >
                    <svg lucideArrowUp [size]="18" aria-hidden="true"></svg>
                  </button>
                  <button
                    matIconButton
                    type="button"
                    (click)="move(i, 1)"
                    [disabled]="i === t()!.sections.length - 1"
                    [attr.aria-label]="'Move ' + sectionLabel(s.key) + ' down'"
                  >
                    <svg lucideArrowDown [size]="18" aria-hidden="true"></svg>
                  </button>
                </li>
              }
            </ul>
            <p class="m-0 font-semibold">Medicine table columns</p>
            <div class="flex flex-wrap gap-x-4">
              @for (c of columns; track c) {
                <mat-checkbox [name]="'c-' + c" [(ngModel)]="t()!.columns[c]" (change)="touch()">
                  {{ words[c].en }}
                </mat-checkbox>
              }
            </div>
          </fieldset>

          <fieldset>
            <legend>Footer</legend>
            <div class="grid2">
              <app-image-field
                label="Signature"
                target="letterhead"
                hint="Scan or photo of your signature on white paper."
                [(url)]="signature"
              />
              <app-image-field
                label="Stamp"
                target="letterhead"
                hint="Optional clinic or doctor stamp."
                [(url)]="stamp"
              />
            </div>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Note at the bottom</mat-label>
              <input matInput name="disc" [(ngModel)]="t()!.footer.disclaimer" maxlength="200" />
            </mat-form-field>
            <mat-slide-toggle name="verify" [(ngModel)]="t()!.footer.showVerify" (change)="touch()">
              Print the verify QR code (lets pharmacies check it is genuine)
            </mat-slide-toggle>
          </fieldset>

          <div class="actions">
            <span class="text-sm text-ink-soft" aria-live="polite">{{
              dirty() ? 'Unsaved changes' : ''
            }}</span>
            <span class="flex-1"></span>
            <button matButton type="button" (click)="reset()">Refill from profile</button>
            <button matButton="filled" type="submit" [disabled]="busy()">
              {{ busy() ? 'Saving…' : 'Save letterhead' }}
            </button>
          </div>
        </form>

        <aside class="preview" tabindex="0" aria-label="Sample prescription">
          <div class="paper" [class.a5]="t()!.paper === 'A5'" [style.padding.mm]="t()!.marginMm">
            <app-rx-sheet [rx]="sample" [layout]="preview()" [siteUrl]="siteUrl" />
          </div>
        </aside>
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }
    .split {
      display: grid;
      gap: 1.5rem;
      align-items: start;
    }
    @media (min-width: 1200px) {
      .split {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
      }
      .preview {
        position: sticky;
        top: 1rem;
        max-height: calc(100dvh - 6rem);
        overflow: auto;
      }
    }
    .form {
      display: grid;
      gap: 1rem;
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
    .grid2 {
      display: grid;
      gap: 0.75rem;
    }
    @media (min-width: 640px) {
      .grid2 {
        grid-template-columns: 1fr 1fr;
      }
    }
    .swatch {
      width: 2.75rem;
      height: 2.75rem;
      padding: 0;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-sm);
      background: none;
      cursor: pointer;
    }
    .sections {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .sections li {
      display: flex;
      align-items: center;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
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
    .paper {
      width: 210mm;
      min-height: 297mm;
      max-width: 100%;
      box-sizing: border-box;
      background: #fff;
      box-shadow: var(--app-shadow-2);
      overflow-x: auto;
    }
    .paper.a5 {
      width: 148mm;
      min-height: 210mm;
    }
  `,
})
export class LetterheadDesigner {
  private readonly rxs = inject(DoctorPrescriptions);
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(Toast);
  protected readonly siteUrl = inject(APP_ENVIRONMENT).siteUrl;

  protected readonly languages = LANGUAGES;
  protected readonly columns = COLUMNS;
  protected readonly words = WORDS;
  protected readonly sample: RxSheetData = {
    content: SAMPLE_CONTENT,
    patientName: 'Sample Patient',
    patientAgeSex: '34 y · Female',
    date: todayIst(),
    status: 'final',
    version: 1,
    verifyCode: 'ABCD-2345',
  };

  private readonly clinics = resource({ loader: () => this.data.cachedList<Clinic>('clinics') });
  /** Empty until the profile loads (this is created before WorkspaceGate shows it). */
  protected readonly places = computed(() => {
    const p = valueOf(this.ws.profile);
    if (!p) return [];
    const names = new Map((valueOf(this.clinics) ?? []).map((c) => [c.id, c.name]));
    const list = (p?.clinicIds ?? []).map((id) => ({ id, name: names.get(id) ?? 'Clinic' }));
    list.push({ id: 'online', name: 'Online consultation' });
    return list;
  });

  protected readonly location = signal('');
  protected readonly busy = signal(false);
  private readonly rev = signal(0);
  private readonly savedRev = signal(0);
  protected readonly dirty = computed(() => this.rev() !== this.savedRev());

  private readonly source = resource({
    params: () => this.location() || undefined,
    loader: ({ params }) => this.rxs.template(params),
  });
  protected readonly loaded = computed(() => valueOf(this.source));
  /** Working copy, edited in place by the form. */
  protected readonly t = signal<RxTemplate | null>(null);
  protected readonly preview = computed(() => {
    this.rev();
    return structuredClone(this.t()!);
  });

  constructor() {
    effect(() => {
      const places = this.places();
      if (!untracked(this.location) && places.length) this.location.set(places[0].id);
    });
    effect(() => {
      const l = this.loaded();
      untracked(() => {
        this.t.set(l ? structuredClone(l.template) : null);
        this.rev.set(0);
        this.savedRev.set(0);
      });
    });
  }

  protected get logo(): string | null {
    return this.t()?.logoUrl ?? null;
  }
  protected set logo(v: string | null) {
    this.t()!.logoUrl = v;
    this.touch();
  }
  protected get signature(): string | null {
    return this.t()?.footer.signatureUrl ?? null;
  }
  protected set signature(v: string | null) {
    this.t()!.footer.signatureUrl = v;
    this.touch();
  }
  protected get stamp(): string | null {
    return this.t()?.footer.stampUrl ?? null;
  }
  protected set stamp(v: string | null) {
    this.t()!.footer.stampUrl = v;
    this.touch();
  }

  protected touch(): void {
    this.rev.update((n) => n + 1);
  }

  protected sectionLabel(s: RxSection): string {
    return SECTION_LABELS[s].en;
  }

  protected move(i: number, by: number): void {
    const list = this.t()!.sections;
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.touch();
  }

  protected async pick(location: string): Promise<void> {
    if (
      this.dirty() &&
      !(await this.confirm.ask({
        title: 'Discard changes?',
        message: 'This letterhead has unsaved changes.',
        confirmLabel: 'Discard',
        destructive: true,
      }))
    )
      return;
    this.location.set(location);
  }

  /** Header text again from the profile and clinic (other settings stay). */
  protected reset(): void {
    const t = this.t();
    if (!t) return;
    const clinic =
      this.location() === 'online'
        ? null
        : ((valueOf(this.clinics) ?? []).find((c) => c.id === this.location()) ?? null);
    const base = defaultTemplate({
      doctor: (valueOf(this.ws.profile) ?? {}) as Parameters<typeof defaultTemplate>[0]['doctor'],
      clinic,
    });
    t.header = base.header;
    this.touch();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const t = this.t();
    if (!t) return;
    t.marginMm = clamp(Number(t.marginMm) || 14, 5, 30);
    t.fontPt = clamp(Number(t.fontPt) || 10.5, 8, 14);
    if (!/^#[0-9a-f]{6}$/i.test(t.accent)) t.accent = '#6b7c5e';
    this.busy.set(true);
    try {
      t.version = await this.rxs.saveTemplate(this.location(), t);
      this.savedRev.set(this.rev());
      this.source.reload();
      this.toast.ok(`Letterhead saved (version ${t.version}).`);
    } catch (err) {
      this.toast.error(err, 'The letterhead could not be saved.');
    } finally {
      this.busy.set(false);
    }
  }
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
