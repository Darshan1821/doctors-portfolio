import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Temporary page for routes whose feature lands in a later phase (see docs/PROGRESS.md). */
@Component({
  selector: 'app-placeholder-page',
  template: `
    <section class="placeholder">
      <h1>{{ title }}</h1>
      <p>Coming in {{ phase }}.</p>
    </section>
  `,
  styles: `
    .placeholder {
      padding: 2rem;
    }
  `,
})
export class PlaceholderPage {
  private readonly data = inject(ActivatedRoute).snapshot.data;
  protected readonly title: string = this.data['title'] ?? 'Coming soon';
  protected readonly phase: string = this.data['phase'] ?? 'a later phase';
}
