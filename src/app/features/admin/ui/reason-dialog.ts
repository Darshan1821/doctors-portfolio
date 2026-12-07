import { Component, Service, inject, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

export interface ReasonOptions {
  title: string;
  message: string;
  label: string;
  confirmLabel: string;
  destructive?: boolean;
}

/** Asks for a short written reason (rejections, suspensions); it is shown to the person affected. */
@Component({
  selector: 'app-reason-dialog',
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, FormField],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <form (submit)="done($event)" novalidate>
      <mat-dialog-content>
        <div class="app-form-grid">
          <p class="m-0">{{ data.message }}</p>
          <mat-form-field>
            <mat-label>{{ data.label }}</mat-label>
            <textarea matInput [formField]="f.reason" rows="4" cdkFocusInitial></textarea>
            <mat-hint align="end">{{ f.reason().value().length }} / 1000</mat-hint>
            <mat-error>Write at least 5 characters.</mat-error>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>Cancel</button>
        <button matButton="filled" type="submit" [class.destructive]="data.destructive">
          {{ data.confirmLabel }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .destructive {
      --mat-button-filled-container-color: var(--mat-sys-error);
      --mat-button-filled-label-text-color: var(--mat-sys-on-error);
    }
  `,
})
export class ReasonDialog {
  protected readonly data = inject<ReasonOptions>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ReasonDialog, string>);
  private readonly model = signal({ reason: '' });
  protected readonly f = form(this.model, (p) => {
    required(p.reason);
    minLength(p.reason, 5);
    maxLength(p.reason, 1000);
  });

  protected done(event: Event): void {
    event.preventDefault();
    this.f.reason().markAsTouched();
    if (this.f().invalid()) return;
    this.ref.close(this.model().reason.trim());
  }
}

@Service()
export class AskReason {
  private readonly dialog = inject(MatDialog);

  /** The reason, or `null` if cancelled. */
  async ask(options: ReasonOptions): Promise<string | null> {
    const ref = this.dialog.open<ReasonDialog, ReasonOptions, string>(ReasonDialog, {
      data: options,
      width: '32rem',
    });
    return (await firstValueFrom(ref.afterClosed())) ?? null;
  }
}
