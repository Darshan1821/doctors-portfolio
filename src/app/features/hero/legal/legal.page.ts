import { Component, computed, inject, input } from '@angular/core';
import { Seo } from '../../../shared/seo/seo';
import { HeroData } from '../data/hero-data';
import { Crumb, PageHeader } from '../ui/page-header';

/**
 * `/privacy` and `/terms`. A plain-language starting text, **to be reviewed by
 * the clinic** before launch (DPDP Act 2023 notice; patients consent to it at
 * sign-up, PAT-1).
 */
@Component({
  selector: 'app-legal-page',
  imports: [PageHeader],
  template: `
    <app-page-header
      background="testimonial-bg"
      eyebrow="Policies"
      [title]="kind() === 'privacy' ? 'Privacy notice' : 'Terms of use'"
      [crumbs]="crumbs()"
    />
    <article class="prose mx-auto max-w-3xl px-4 py-14">
      @if (kind() === 'privacy') {
        <p>
          This notice explains what personal data the clinic collects through this website and app,
          why, and your rights under the Digital Personal Data Protection Act, 2023.
        </p>
        <h2>What we collect</h2>
        <ul>
          <li>
            Your name, email (from Google sign-in), mobile number, and optionally date of birth,
            gender and city.
          </li>
          <li>
            Appointment details: doctor, clinic, time, reason for visit, and payment references (UPI
            reference and an optional screenshot).
          </li>
          <li>
            Health details you choose to give (allergies, conditions, medicines, lifestyle, answers
            before a visit) and records your doctor creates: prescriptions, reports and notes.
          </li>
          <li>
            Family members you add to your account (name, relation, and optionally date of birth,
            gender and mobile number).
          </li>
          <li>Ratings and comments you leave after a visit.</li>
          <li>
            Your Prakriti quiz result, only if you save it to your profile. The quiz itself runs in
            your browser and sends nothing.
          </li>
          <li>Messages you send through the contact and "Ask the doctor" forms.</li>
        </ul>
        <h2>Why</h2>
        <p>
          To book and manage your appointments, let your doctor treat you and keep your records,
          confirm payments, and send you booking updates and reminders. We do not sell your data or
          use it for advertising.
        </p>
        <h2>Who can see it</h2>
        <p>
          Only you and the doctors you book with can see your health records. Clinic staff can see
          enquiries sent through the website. Payments go directly to the doctor's UPI account; we
          never see your bank or card details. A rating or comment appears on the website only if
          you agree, as your first name and the initial of your last name, and you can withdraw that
          at any time from your account.
        </p>
        <h2>Where it is kept</h2>
        <p>
          On Google Firebase (database and sign-in) and the clinic's Google account (email and
          private files such as reports). Requests from the app go through a small server run on
          Cloudflare, which also checks that forms are sent by people, not bots. If you install the
          app, your newest prescription is kept on your phone so you can open it without internet;
          it is removed when you sign out. Medical records are kept as the law requires, even if you
          close your account.
        </p>
        <p>
          Online consultations take place on Jitsi Meet or Google Meet, through a private link shown
          in your booking; the app does not record calls. To count visits, the public pages (never
          your account pages) use Cloudflare Web Analytics, which sets no cookies and collects no
          personal details.
        </p>
        <h2>Your rights</h2>
        <p>
          You can see and correct your details in your account, download a copy of your data, ask us
          to close your account (both under <strong>My details</strong>), and withdraw consent for
          future processing. If you add a family member, you confirm you may share their details
          (for a child, as their parent or guardian). Contact the clinic on {{ phone() }} to make a
          request or a complaint; we will reply within 30 days.
        </p>
      } @else {
        <p>By using this website and booking an appointment, you agree to these terms.</p>
        <h2>Appointments</h2>
        <ul>
          <li>
            A booking is confirmed only when the doctor confirms it. Paid bookings are confirmed
            after the doctor checks the payment.
          </li>
          <li>
            A time held for UPI payment is released if the payment reference is not entered within
            the time shown.
          </li>
          <li>
            You can reschedule once and cancel online up to the cut-off shown on your booking; after
            that, please call the clinic.
          </li>
          <li>
            The doctor may reschedule or cancel if needed; you will be told and refunded where you
            paid.
          </li>
        </ul>
        <h2>Payments and refunds</h2>
        <p>
          Fees are paid directly to the doctor by UPI or at the clinic. Refunds for cancelled paid
          bookings are made by the doctor to the account you paid from.
        </p>
        <h2>Medical advice</h2>
        <p>
          Articles, answers and the Prakriti quiz on this website are general information, not a
          diagnosis. In an emergency, go to the nearest hospital.
        </p>
        <h2>Reviews</h2>
        <p>
          Reviews must be about your own visit and must not include other people's details. The
          clinic may choose not to show a review on the website, and shows one only with your
          consent.
        </p>
        <h2>Contact</h2>
        <p>Questions about these terms: call the clinic on {{ phone() }}.</p>
      }
      <p class="updated">Last updated: 9 December 2026</p>
    </article>
  `,
  styles: `
    .prose h2 {
      margin: 2rem 0 0.75rem;
      font-size: 1.5rem;
    }
    .prose p,
    .prose li {
      line-height: 1.7;
      color: var(--app-ink-soft);
    }
    .prose ul {
      padding-left: 1.25rem;
    }
    .updated {
      margin-top: 2.5rem;
      font-size: 0.875rem;
    }
  `,
})
export class LegalPage {
  readonly kind = input<'privacy' | 'terms'>('privacy');
  private readonly data = inject(HeroData);
  protected readonly phone = computed(() => this.data.settings().phone);
  protected readonly crumbs = computed<Crumb[]>(() => [
    { label: 'Home', link: '/' },
    { label: this.kind() === 'privacy' ? 'Privacy' : 'Terms' },
  ]);

  constructor() {
    const seo = inject(Seo);
    queueMicrotask(() =>
      seo.set({
        title: this.kind() === 'privacy' ? 'Privacy notice' : 'Terms of use',
        description: 'How the clinic handles your data, appointments, payments and refunds.',
        path: `/${this.kind()}`,
      }),
    );
  }
}
