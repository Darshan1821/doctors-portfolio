import { Component, inject, input, signal, viewChild } from '@angular/core';
import {
  FormField,
  email,
  form,
  maxLength,
  minLength,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LucideCircleCheck, LucideSend } from '@lucide/angular';
import { ApiError } from '../../../core/api/worker-api';
import { QueryRepository } from '../../../data/repositories/query.repository';
import { Turnstile } from '../../../shared/ui/turnstile';

interface ContactModel {
  name: string;
  email: string;
  phone: string;
  message: string;
  /** Honeypot: hidden from people, filled by bots (HERO-12). */
  website: string;
}

const empty = (): ContactModel => ({ name: '', email: '', phone: '', message: '', website: '' });

/**
 * General enquiry (to admin) or "Ask the doctor" when `doctorId` is set (HERO-7).
 * Limits mirror the Firestore create rule so the rule never rejects valid input.
 */
@Component({
  selector: 'app-contact-form',
  imports: [
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    LucideSend,
    LucideCircleCheck,
    Turnstile,
  ],
  template: `
    @if (sent()) {
      <div class="grid justify-items-center gap-3 py-8 text-center" role="status">
        <svg lucideCircleCheck [size]="48" class="text-olive" aria-hidden="true"></svg>
        <p class="m-0 font-display text-2xl">Thank you, your message has been sent.</p>
        <p class="m-0 text-ink-soft">
          {{ doctorName() ? doctorName() + ' will' : 'We will' }} get back to you soon, usually
          within a day.
        </p>
        <button matButton type="button" (click)="reset()">Send another message</button>
      </div>
    } @else {
      <form (submit)="send($event)" novalidate class="grid gap-1">
        <div class="grid gap-x-4 sm:grid-cols-2">
          <mat-form-field>
            <mat-label>Your name</mat-label>
            <input matInput [formField]="f.name" autocomplete="name" />
            <mat-error>Please enter your name.</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Mobile number</mat-label>
            <input matInput [formField]="f.phone" type="tel" inputmode="tel" autocomplete="tel" />
            <mat-error>Enter a valid mobile number.</mat-error>
          </mat-form-field>
        </div>
        <mat-form-field>
          <mat-label>Email</mat-label>
          <input matInput [formField]="f.email" type="email" autocomplete="email" />
          <mat-error>Enter a valid email address.</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>{{
            doctorName() ? 'Your question for ' + doctorName() : 'How can we help?'
          }}</mat-label>
          <textarea matInput [formField]="f.message" rows="5"></textarea>
          <mat-hint align="end">{{ f.message().value().length }} / 2000</mat-hint>
          <mat-error>Please write a short message (2–2000 characters).</mat-error>
        </mat-form-field>
        <div class="hp" aria-hidden="true">
          <label>Website <input [formField]="f.website" tabindex="-1" autocomplete="off" /></label>
        </div>
        <p class="m-0 text-xs text-ink-soft">
          Please don't share medical reports here. We use your details only to reply to you.
        </p>
        @if (queries.needsCaptcha) {
          <app-turnstile [(token)]="captcha" [action]="doctorId() ? 'ask_doctor' : 'contact'" />
        }
        @if (failed()) {
          <p class="m-0 text-sm text-error" role="alert">
            {{ failed() }} If it keeps failing, contact us on WhatsApp.
          </p>
        }
        <div class="pt-3">
          <button matButton="filled" type="submit" [disabled]="f().submitting()">
            <svg lucideSend matButtonIcon [size]="16" aria-hidden="true"></svg>
            {{ f().submitting() ? 'Sending…' : 'Send message' }}
          </button>
        </div>
      </form>
    }
  `,
  styles: `
    .hp {
      position: absolute;
      left: -10000px;
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
  `,
})
export class ContactForm {
  readonly doctorId = input<string>();
  readonly doctorName = input<string>();

  protected readonly queries = inject(QueryRepository);
  protected readonly sent = signal(false);
  /** Error message for the last attempt, or '' when there is none. */
  protected readonly failed = signal('');
  protected readonly captcha = signal('');
  private readonly turnstile = viewChild(Turnstile);
  /** Kept across retries of the same message so the Worker stores it only once. */
  private attemptKey = newKey();

  private readonly model = signal<ContactModel>(empty());
  protected readonly f = form(this.model, (p) => {
    required(p.name);
    minLength(p.name, 2);
    maxLength(p.name, 100);
    required(p.email);
    email(p.email);
    maxLength(p.email, 254);
    required(p.phone);
    pattern(p.phone, /^[+0-9 ()-]{7,20}$/);
    required(p.message);
    minLength(p.message, 2);
    maxLength(p.message, 2000);
  });

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    this.failed.set('');
    await submit(this.f, async () => {
      const v = this.model();
      // Bots fill the hidden field: pretend success, store nothing.
      if (v.website) {
        this.sent.set(true);
        return;
      }
      if (this.queries.needsCaptcha && !this.captcha()) {
        this.failed.set('Please wait a moment for the spam check to finish, then send again.');
        return;
      }
      try {
        await this.queries.create(
          {
            patientName: v.name.trim(),
            patientEmail: v.email.trim(),
            patientMobileNo: v.phone.trim(),
            message: v.message.trim(),
            doctorId: this.doctorId(),
          },
          { turnstileToken: this.captcha(), idempotencyKey: this.attemptKey },
        );
        this.sent.set(true);
        this.attemptKey = newKey();
      } catch (err) {
        this.failed.set(
          err instanceof ApiError && err.status > 0 && err.status < 500
            ? err.message
            : 'Sorry, the message could not be sent. Please try again.',
        );
      } finally {
        // Turnstile tokens are single-use.
        this.turnstile()?.reset();
      }
    });
  }

  protected reset(): void {
    this.model.set(empty());
    this.f().reset();
    this.sent.set(false);
  }
}

function newKey(): string {
  return crypto.randomUUID();
}
