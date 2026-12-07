import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { DoctorWorkspace } from '../data/workspace';

/** Shows its content once the doctor's profile is loaded; loading and error states otherwise. */
@Component({
  selector: 'app-workspace-gate',
  imports: [EmptyState, Skeleton, MatButtonModule],
  template: `
    @if (ws.profile.isLoading() && !ws.profile.hasValue()) {
      <app-skeleton label="Loading your profile" [rows]="6" />
    } @else if (ws.profile.error()) {
      <app-empty-state framed tone="error" title="Your profile could not be loaded">
        <button matButton="outlined" type="button" (click)="ws.profile.reload()">Retry</button>
      </app-empty-state>
    } @else if (!ws.profile.value()) {
      <app-empty-state
        framed
        title="No profile linked to this account"
        message="Ask the clinic's admin to link your Google account to your doctor profile."
      />
    } @else {
      <ng-content />
    }
  `,
  host: { class: 'grid gap-6' },
})
export class WorkspaceGate {
  protected readonly ws = inject(DoctorWorkspace);
}
