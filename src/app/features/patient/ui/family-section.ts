import { Component, Injector, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { LucidePencil, LucidePlus, LucideUsers } from '@lucide/angular';
import { ageSex } from '../../../data/clinical/types';
import { todayIst } from '../../../shared/time/ist';
import { Toast } from '../../../shared/ui/toast';
import { FamilyInput, FamilyMember, PatientStore, RELATIONS } from '../data/patient-store';

/** Add or edit one family member (PAT-2). */
@Component({
  selector: 'app-family-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ d ? 'Edit ' + d.name : 'Add a family member' }}</h2>
    <mat-dialog-content>
      <p class="mt-0 text-sm text-ink-soft">
        For someone without their own account, like a child or an elderly parent. You book for them
        and see their prescriptions and reports.
      </p>
      <form class="app-form-grid" id="fam" (submit)="save($event)" novalidate>
        <mat-form-field>
          <mat-label>Full name</mat-label>
          <input matInput name="name" [(ngModel)]="m.name" maxlength="100" required />
        </mat-form-field>
        <div class="two">
          <mat-form-field>
            <mat-label>Relation to you</mat-label>
            <mat-select name="rel" [(ngModel)]="m.relation">
              @for (r of relations; track r) {
                <mat-option [value]="r">{{ r }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Date of birth</mat-label>
            <input matInput type="date" name="dob" [(ngModel)]="m.dob" [max]="today" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Gender</mat-label>
            <mat-select name="gender" [(ngModel)]="m.gender">
              <mat-option [value]="null">Prefer not to say</mat-option>
              <mat-option value="female">Female</mat-option>
              <mat-option value="male">Male</mat-option>
              <mat-option value="other">Other</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Their mobile (optional)</mat-label>
            <input matInput type="tel" name="phone" [(ngModel)]="m.phone" maxlength="20" />
            <mat-hint>Leave empty to use yours</mat-hint>
          </mat-form-field>
        </div>
        @if (error()) {
          <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>Cancel</button>
      <button matButton="filled" type="submit" form="fam" [disabled]="busy()">Save</button>
    </mat-dialog-actions>
  `,
  styles: `
    .two {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 560px) {
      .two {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
})
export class FamilyDialog {
  protected readonly d = inject<FamilyMember | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<FamilyDialog, boolean>);
  private readonly store = inject(PatientStore);
  protected readonly relations = RELATIONS;
  protected readonly today = todayIst();
  protected m: FamilyInput = {
    name: this.d?.name ?? '',
    relation: this.d?.relation ?? 'Child',
    dob: this.d?.dob ?? '',
    gender: this.d?.gender ?? null,
    phone: this.d?.phone ?? '',
  };
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.m.name.trim().length < 2) return this.error.set('Enter their full name.');
    if (this.m.phone && !/^[+0-9 ()-]{7,20}$/.test(this.m.phone.trim()))
      return this.error.set('Enter a valid mobile number, or leave it empty.');
    this.busy.set(true);
    try {
      await this.store.saveFamily(this.m, this.d?.id);
      this.ref.close(true);
    } catch {
      this.error.set('Could not save. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }
}

/** PAT-2: the family members this account books for. */
@Component({
  selector: 'app-family-section',
  imports: [MatButtonModule, RouterLink, LucidePencil, LucidePlus, LucideUsers],
  template: `
    <section class="panel" aria-labelledby="fam-h" id="family">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="fam-h" class="m-0 flex items-center gap-2 text-xl">
          <svg lucideUsers [size]="20" aria-hidden="true" class="text-olive"></svg>Family members
        </h2>
        <button matButton="outlined" type="button" (click)="edit(null)">
          <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>Add
        </button>
      </div>
      @let list = store.family.value() ?? [];
      @if (!list.length) {
        <p class="m-0 text-sm text-ink-soft">
          Add a child or parent to book appointments for them and keep their records here.
        </p>
      } @else {
        <ul class="rows">
          @for (p of list; track p.id) {
            <li class="row">
              <span class="grid min-w-0 flex-1">
                <span class="font-semibold">{{ p.name }}</span>
                <span class="text-sm text-ink-soft"
                  >{{ p.relation }}{{ facts(p) ? ' · ' + facts(p) : '' }}</span
                >
              </span>
              <a matButton routerLink="/patient/book" [queryParams]="{ for: p.id }">Book</a>
              <button
                matIconButton
                type="button"
                (click)="edit(p)"
                [attr.aria-label]="'Edit ' + p.name"
              >
                <svg lucidePencil [size]="16" aria-hidden="true"></svg>
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .panel {
      display: grid;
      gap: 1rem;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .rows {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 3.5rem;
    }
    .row + .row {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
  `,
})
export class FamilySection {
  protected readonly store = inject(PatientStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly toast = inject(Toast);

  protected facts(p: FamilyMember): string {
    return ageSex(p);
  }

  protected edit(p: FamilyMember | null): void {
    this.dialog
      .open(FamilyDialog, { data: p, injector: this.injector, width: '32rem', maxWidth: '96vw' })
      .afterClosed()
      .subscribe(
        (saved?: boolean) => saved && this.toast.ok(p ? 'Saved.' : 'Family member added.'),
      );
  }
}
