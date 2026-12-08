import { Component, DOCUMENT, OnDestroy, effect, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

export type PaperSize = 'A4' | 'A5';

/**
 * Wraps printable documents (prescriptions, receipts). Sets `@page` size, shows
 * an on-screen paper preview, and a Print / Save-as-PDF button (PRD §8.5).
 */
@Component({
  selector: 'app-print-page',
  imports: [MatButtonModule],
  template: `
    <div class="toolbar no-print">
      <ng-content select="[toolbar]" />
      <button matButton="filled" type="button" (click)="print()">Print / Save as PDF</button>
    </div>
    <article class="paper" [class.a5]="paper() === 'A5'" [style.padding.mm]="margin()">
      <ng-content />
    </article>
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: 1rem;
      padding: 1rem;
      background: var(--app-cream);
      min-height: 100dvh;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.5rem;
    }
    .paper {
      width: 210mm;
      min-height: 297mm;
      padding: 12mm;
      box-sizing: border-box;
      background: #fff;
      color: #000;
      box-shadow: var(--app-shadow-2);
    }
    .paper.a5 {
      width: 148mm;
      min-height: 210mm;
      padding: 9mm;
    }
    @media print {
      :host {
        display: block;
        padding: 0;
      }
      :host {
        min-height: 0;
        background: none;
      }
      .paper,
      .paper.a5 {
        width: auto;
        min-height: 0;
        padding: 0 !important;
        box-shadow: none;
      }
    }
  `,
})
export class PrintPage implements OnDestroy {
  readonly paper = input<PaperSize>('A4');
  /** Page margin in millimetres (default 12 for A4, 9 for A5). */
  readonly marginMm = input<number | null>(null);
  protected readonly margin = () => this.marginMm() ?? (this.paper() === 'A5' ? 9 : 12);
  private readonly document = inject(DOCUMENT);
  private readonly pageStyle = this.document.createElement('style');

  constructor() {
    this.document.head.appendChild(this.pageStyle);
    effect(() => {
      this.pageStyle.textContent = `@page { size: ${this.paper()}; margin: ${this.margin()}mm; }`;
    });
  }

  print(): void {
    this.document.defaultView?.print();
  }

  ngOnDestroy(): void {
    this.pageStyle.remove();
  }
}
