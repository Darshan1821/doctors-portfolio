import { Component, inject, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FirestoreData } from '../../../data/firestore-data';
import { Faq } from '../../../data/models';
import { Toast } from '../../../shared/ui/toast';

export interface FaqDialogData {
  faq?: Faq;
  authorUid: string;
  nextOrder: number;
}

/** DOC-32: add or edit one of the doctor's own FAQs. */
@Component({
  selector: 'app-faq-dialog',
  imports: [
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ d.faq ? 'Edit question' : 'Add a question' }}</h2>
    <form (submit)="save($event)" novalidate>
      <mat-dialog-content>
        <div class="app-form-grid">
          <mat-form-field>
            <mat-label>Question</mat-label>
            <input matInput [formField]="f.question" cdkFocusInitial />
            <mat-error>5 to 200 characters.</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Answer</mat-label>
            <textarea matInput rows="7" [formField]="f.answer"></textarea>
            <mat-hint align="end">{{ f.answer().value().length }} / 2000</mat-hint>
            <mat-error>10 to 2000 characters.</mat-error>
          </mat-form-field>
          <mat-slide-toggle [formField]="f.active">Show on the website</mat-slide-toggle>
        </div>
        @if (error()) {
          <p class="m-0 mt-3 text-sm text-error" role="alert">{{ error() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>Cancel</button>
        <button matButton="filled" type="submit" [disabled]="f().submitting()">
          {{ f().submitting() ? 'Saving…' : 'Save' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class FaqDialog {
  protected readonly d = inject<FaqDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<FaqDialog, boolean>);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);
  protected readonly error = signal('');

  private readonly model = signal({
    question: this.d.faq?.question ?? '',
    answer: this.d.faq?.answer ?? '',
    active: this.d.faq?.active ?? true,
  });
  protected readonly f = form(this.model, (p) => {
    required(p.question);
    minLength(p.question, 5);
    maxLength(p.question, 200);
    required(p.answer);
    minLength(p.answer, 10);
    maxLength(p.answer, 2000);
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    await submit(this.f, async () => {
      const m = this.model();
      const body = { question: m.question.trim(), answer: m.answer.trim(), active: m.active };
      try {
        if (this.d.faq) await this.data.update(`faqs/${this.d.faq.id}`, body);
        else
          await this.data.create('faqs', {
            ...body,
            authorUid: this.d.authorUid,
            order: this.d.nextOrder,
          });
        this.toast.ok('Question saved.');
        this.ref.close(true);
      } catch {
        this.error.set('The question could not be saved. Please try again.');
      }
    });
  }
}
