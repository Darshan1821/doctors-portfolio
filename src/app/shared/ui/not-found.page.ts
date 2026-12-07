import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { Seo } from '../seo/seo';
import { EmptyState } from './empty-state';

@Component({
  selector: 'app-not-found-page',
  imports: [MatButtonModule, RouterLink, EmptyState],
  template: `
    <main id="main" class="mx-auto grid max-w-xl justify-items-center gap-6 px-4 py-24 text-center">
      <h1 class="m-0 text-5xl italic">Page not found</h1>
      <app-empty-state
        title="We couldn't find that page"
        message="It may have moved. Try the home page or our treatments."
      />
      <div class="flex flex-wrap justify-center gap-3">
        <a matButton="filled" routerLink="/">Go to home</a>
        <a matButton="outlined" routerLink="/treatments">Treatments</a>
      </div>
    </main>
  `,
})
export class NotFoundPage {
  constructor() {
    inject(Seo).set({
      title: 'Page not found',
      description: 'The page you are looking for does not exist.',
      path: '/not-found',
      noindex: true,
    });
  }
}
