import { Component, computed, effect, input, signal } from '@angular/core';
import { qrDataUrl } from '../../data/booking/booking-ui';
import {
  EXAM_LABELS,
  Prescription,
  RxColumn,
  RxContent,
  RxSection,
  RxTemplate,
  SECTION_LABELS,
  TIME_LABELS,
  WORDS,
  lines,
  say,
} from '../../data/clinical/rx';

export type RxSheetData = Pick<
  Prescription,
  'content' | 'patientName' | 'date' | 'status' | 'version'
> &
  Partial<Pick<Prescription, 'patientAgeSex' | 'verifyCode' | 'supersededBy'>>;

const COLUMNS: RxColumn[] = ['dose', 'frequency', 'time', 'anupana', 'duration', 'notes'];

/**
 * A prescription on paper (PRD §8.4–8.5): letterhead, patient line, the sections
 * in the template's order and language, and the footer with signature and the
 * verify QR. Used for the writer's live preview, the template designer, the
 * patient's view and printing.
 */
@Component({
  selector: 'app-rx-sheet',
  template: `
    <div
      class="sheet"
      [style.--accent]="t().accent"
      [style.font-size.pt]="t().fontPt"
      [attr.lang]="lang()"
    >
      @if (rx().status === 'draft') {
        <div class="watermark" aria-hidden="true">DRAFT</div>
      }
      <header class="head" [class]="'layout-' + t().headerLayout">
        <div class="clinic">
          @if (t().logoUrl) {
            <img class="logo" [src]="t().logoUrl" alt="" />
          }
          <div>
            <p class="clinic-name">{{ h().clinicName }}</p>
            @if (h().address) {
              <p>{{ h().address }}</p>
            }
            @if (h().phone || h().timings) {
              <p>{{ contact() }}</p>
            }
          </div>
        </div>
        <div class="doctor">
          <p class="doctor-name">{{ h().doctorName }}</p>
          @if (h().qualifications) {
            <p>{{ h().qualifications }}</p>
          }
          @if (h().registration) {
            <p>{{ h().registration }}</p>
          }
        </div>
      </header>

      <div class="patient">
        <span
          ><b>{{ w('patient') }}:</b> {{ rx().patientName }}
          @if (rx().patientAgeSex) {
            ({{ rx().patientAgeSex }})
          }
        </span>
        <span
          ><b>{{ w('date') }}:</b> {{ date(rx().date) }}</span
        >
        @if (rx().verifyCode) {
          <span class="mono"
            >Rx {{ rx().verifyCode }}{{ rx().version > 1 ? ' · v' + rx().version : '' }}</span
          >
        }
      </div>
      @if (rx().supersededBy) {
        <p class="replaced">This prescription has been replaced by a newer version.</p>
      }

      @for (s of shown(); track s) {
        <section class="sec">
          <h2>{{ label(s) }}</h2>
          @switch (s) {
            @case ('complaints') {
              <ul>
                @for (x of c().complaints; track $index) {
                  <li>
                    {{ x.complaint }}
                    @if (x.duration) {
                      <span class="soft"> · {{ x.duration }}</span>
                    }
                  </li>
                }
              </ul>
              @if (c().history) {
                <p class="pre">
                  <b>{{ w('history') }}:</b> {{ c().history }}
                </p>
              }
            }
            @case ('exam') {
              <dl class="exam">
                @for (e of exam(); track e.key) {
                  <div>
                    <dt>{{ e.label }}</dt>
                    <dd>{{ e.value }}</dd>
                  </div>
                }
              </dl>
            }
            @case ('diagnosis') {
              @if (c().diagnosis.roga) {
                <p class="dx">{{ c().diagnosis.roga }}</p>
              }
              @if (c().diagnosis.modern) {
                <p class="soft">{{ w('modern') }}: {{ c().diagnosis.modern }}</p>
              }
            }
            @case ('medicines') {
              <table class="meds">
                <thead>
                  <tr>
                    <th class="num">#</th>
                    <th>{{ w('medicine') }}</th>
                    @for (col of cols(); track col) {
                      <th>{{ w(col) }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (m of c().medicines; track $index) {
                    <tr>
                      <td class="num">{{ $index + 1 }}</td>
                      <td>
                        <b>{{ m.name }}</b>
                        @if (m.form) {
                          <span class="soft"> ({{ m.form }})</span>
                        }
                      </td>
                      @for (col of cols(); track col) {
                        <td>{{ cell(m, col) }}</td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            }
            @case ('procedures') {
              <ul>
                @for (p of c().procedures; track $index) {
                  <li>
                    <b>{{ p.name }}</b>
                    @if (p.sessions) {
                      · {{ p.sessions }} {{ w('sessions') }}
                    }
                    @if (p.notes) {
                      <span class="soft"> · {{ p.notes }}</span>
                    }
                  </li>
                }
              </ul>
            }
            @case ('pathya') {
              <div class="diet">
                @if (pathya().length) {
                  <div>
                    <h3>{{ w('pathya') }}</h3>
                    <ul>
                      @for (l of pathya(); track $index) {
                        <li>{{ l }}</li>
                      }
                    </ul>
                  </div>
                }
                @if (apathya().length) {
                  <div>
                    <h3>{{ w('apathya') }}</h3>
                    <ul>
                      @for (l of apathya(); track $index) {
                        <li>{{ l }}</li>
                      }
                    </ul>
                  </div>
                }
              </div>
            }
            @case ('vihara') {
              <ul>
                @for (l of list(c().vihara); track $index) {
                  <li>{{ l }}</li>
                }
              </ul>
            }
            @case ('investigations') {
              <ul>
                @for (l of list(c().investigations); track $index) {
                  <li>{{ l }}</li>
                }
              </ul>
            }
            @case ('followUp') {
              <p>
                @if (c().followUp.date) {
                  <b>{{ date(c().followUp.date!) }}</b>
                }
                {{ c().followUp.notes }}
              </p>
            }
          }
        </section>
      }

      <footer class="foot">
        <div class="verify">
          @if (t().footer.showVerify && rx().verifyCode && qr()) {
            <img [src]="qr()" alt="" width="72" height="72" />
            <p>
              {{ w('verify') }}<br />
              <span class="mono">{{ verifyHost() }}/rx/{{ rx().verifyCode }}</span>
            </p>
          }
        </div>
        <div class="sign">
          @if (t().footer.stampUrl) {
            <img class="stamp" [src]="t().footer.stampUrl" alt="" />
          }
          @if (t().footer.signatureUrl) {
            <img class="signature" [src]="t().footer.signatureUrl" alt="" />
          } @else {
            <span class="line"></span>
          }
          <p>
            <b>{{ h().doctorName }}</b>
          </p>
          @if (h().registration) {
            <p class="soft">{{ h().registration }}</p>
          }
        </div>
      </footer>
      @if (t().footer.disclaimer) {
        <p class="disclaimer">{{ t().footer.disclaimer }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      color: #1d1d1b;
    }
    .sheet {
      /* Accent as text colour: darkened so any doctor-chosen accent stays readable (AA). */
      --accent-ink: color-mix(in srgb, var(--accent) 78%, #000);
      position: relative;
      display: grid;
      gap: 0.9em;
      font-family: var(--app-font-body), 'Noto Sans Gujarati', 'Noto Sans Devanagari', sans-serif;
      line-height: 1.4;
    }
    p,
    ul,
    h2,
    h3,
    dl {
      margin: 0;
    }
    .watermark {
      position: absolute;
      inset: 30% 0 auto;
      text-align: center;
      font-size: 6em;
      font-weight: 700;
      letter-spacing: 0.2em;
      color: rgb(0 0 0 / 0.06);
      transform: rotate(-20deg);
      pointer-events: none;
    }
    .head {
      display: flex;
      justify-content: space-between;
      gap: 1.5em;
      padding-bottom: 0.7em;
      border-bottom: 2.5pt solid var(--accent);
    }
    .head p {
      font-size: 0.88em;
    }
    .clinic {
      display: flex;
      gap: 0.8em;
      align-items: flex-start;
    }
    .logo {
      width: 3.6em;
      height: 3.6em;
      object-fit: contain;
    }
    .clinic-name,
    .doctor-name {
      font-family: var(--app-font-display), serif;
      font-size: 1.55em !important;
      font-weight: 600;
      color: var(--accent-ink);
      line-height: 1.15;
    }
    .layout-split {
      flex-direction: row-reverse;
    }
    .layout-split .clinic {
      text-align: right;
      flex-direction: row-reverse;
    }
    .layout-left {
      flex-direction: column;
      gap: 0.4em;
    }
    .layout-centre {
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 0.4em;
    }
    .layout-centre .clinic {
      flex-direction: column;
      align-items: center;
    }
    .patient {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.3em 1.5em;
      padding: 0.45em 0.7em;
      background: color-mix(in srgb, var(--accent) 9%, #fff);
      border-radius: 3pt;
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }
    .replaced {
      padding: 0.4em 0.7em;
      border: 1pt solid #b3261e;
      color: #b3261e;
      font-weight: 700;
    }
    .sec {
      display: grid;
      gap: 0.3em;
      break-inside: avoid;
    }
    h2 {
      font-size: 0.82em;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--accent-ink);
      border-bottom: 0.5pt solid color-mix(in srgb, var(--accent) 40%, #fff);
      padding-bottom: 0.15em;
    }
    h3 {
      font-size: 0.9em;
    }
    ul {
      padding-left: 1.2em;
    }
    .soft {
      color: #555;
    }
    .pre {
      white-space: pre-line;
    }
    .dx {
      font-weight: 700;
      font-size: 1.1em;
    }
    .exam {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25em 1.4em;
    }
    .exam div {
      display: flex;
      gap: 0.35em;
    }
    .exam dt {
      color: #555;
    }
    .exam dt::after {
      content: ':';
    }
    .exam dd {
      margin: 0;
      font-weight: 600;
    }
    .meds {
      width: 100%;
      border-collapse: collapse;
    }
    .meds th,
    .meds td {
      padding: 0.3em 0.4em;
      border-bottom: 0.5pt solid #ccc;
      text-align: left;
      vertical-align: top;
    }
    .meds th {
      font-size: 0.85em;
      color: #555;
      font-weight: 600;
    }
    .meds .num {
      width: 1.5em;
      color: #555;
    }
    .meds tr {
      break-inside: avoid;
    }
    .diet {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1em;
    }
    .foot {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1em;
      margin-top: 1.5em;
      break-inside: avoid;
    }
    .verify {
      display: flex;
      align-items: center;
      gap: 0.5em;
      font-size: 0.8em;
    }
    .sign {
      display: grid;
      justify-items: center;
      gap: 0.15em;
      text-align: center;
      position: relative;
      min-width: 12em;
    }
    .signature {
      max-height: 3.5em;
      max-width: 12em;
      object-fit: contain;
    }
    .stamp {
      position: absolute;
      right: 100%;
      bottom: 0;
      max-height: 5em;
      max-width: 6em;
      opacity: 0.9;
    }
    .line {
      width: 11em;
      height: 2.5em;
      border-bottom: 0.5pt solid #555;
    }
    .disclaimer {
      font-size: 0.75em;
      color: #666;
      text-align: center;
    }
    .mono {
      font-family: ui-monospace, monospace;
      letter-spacing: 0.04em;
    }
  `,
})
export class RxSheet {
  readonly rx = input.required<RxSheetData>();
  readonly layout = input.required<RxTemplate>();
  /** Site origin for the verify link, e.g. https://example.com */
  readonly siteUrl = input('');

  protected readonly t = this.layout;
  protected readonly h = computed(() => this.t().header);
  protected readonly c = computed<RxContent>(() => this.rx().content);
  protected readonly contact = computed(() =>
    [this.h().phone, this.h().timings].filter(Boolean).join(' · '),
  );
  protected readonly lang = computed(() => {
    const l = this.t().language;
    return l === 'gu' ? 'gu' : l === 'hi' ? 'hi' : 'en';
  });
  protected readonly qr = signal('');
  protected readonly verifyHost = computed(() => this.siteUrl().replace(/^https?:\/\//, ''));
  /** Columns switched on in the template that at least one medicine fills in. */
  protected readonly cols = computed(() =>
    COLUMNS.filter((k) => this.t().columns[k] && this.c().medicines.some((m) => m[k])),
  );
  protected readonly pathya = computed(() => lines(this.c().pathya));
  protected readonly apathya = computed(() => lines(this.c().apathya));
  protected readonly list = lines;

  protected readonly exam = computed(() =>
    (Object.keys(EXAM_LABELS) as (keyof RxContent['exam'])[])
      .filter((k) => this.c().exam[k])
      .map((k) => ({
        key: k,
        label: say(EXAM_LABELS[k], this.t().language),
        value: this.c().exam[k],
      })),
  );

  /** Sections switched on in the template that have something to show. */
  protected readonly shown = computed<RxSection[]>(() => {
    const c = this.c();
    const has: Record<RxSection, boolean> = {
      complaints: c.complaints.length > 0 || !!c.history,
      exam: Object.values(c.exam).some(Boolean),
      diagnosis: !!(c.diagnosis.roga || c.diagnosis.modern),
      medicines: c.medicines.length > 0,
      procedures: c.procedures.length > 0,
      pathya: !!(c.pathya?.trim() || c.apathya?.trim()),
      vihara: !!c.vihara?.trim(),
      investigations: !!c.investigations?.trim(),
      followUp: !!(c.followUp.date || c.followUp.notes),
    };
    return this.t()
      .sections.filter((s) => s.show && has[s.key])
      .map((s) => s.key);
  });

  constructor() {
    effect(() => {
      const code = this.rx().verifyCode;
      if (!code || !this.t().footer.showVerify) return this.qr.set('');
      qrDataUrl(`${this.siteUrl()}/rx/${code}`).then(
        (url) => this.qr.set(url),
        () => this.qr.set(''),
      );
    });
  }

  protected label(s: RxSection): string {
    return say(SECTION_LABELS[s], this.t().language);
  }
  protected w(k: keyof typeof WORDS): string {
    return say(WORDS[k], this.t().language);
  }
  protected cell(m: RxContent['medicines'][number], col: RxColumn): string {
    if (col === 'time') return m.time ? say(TIME_LABELS[m.time], this.t().language) : '';
    return m[col] ?? '';
  }
  protected date(iso: string): string {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
}
