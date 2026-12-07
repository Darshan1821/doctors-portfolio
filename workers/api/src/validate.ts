import { badRequest } from './http';

/**
 * Field validators that mirror the Firestore rules (firestore.rules) and the
 * client forms, so all three agree on what is acceptable.
 */
export class Validator {
  private readonly errors: Record<string, string> = {};

  constructor(private readonly body: Record<string, unknown>) {}

  text(
    field: string,
    label: string,
    min: number,
    max: number,
    opts: { optional?: boolean } = {},
  ): string | undefined {
    const raw = this.body[field];
    if ((raw === undefined || raw === null || raw === '') && opts.optional) return undefined;
    const value = typeof raw === 'string' ? clean(raw) : '';
    if (value.length < min) this.errors[field] = `${label} is required.`;
    else if (value.length > max) this.errors[field] = `${label} must be at most ${max} characters.`;
    return value;
  }

  email(field: string, opts: { optional?: boolean } = {}): string | undefined {
    const value = this.text(field, 'Email', 3, 254, opts);
    if (value && !this.errors[field] && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      this.errors[field] = 'Enter a valid email address.';
    }
    return value?.toLowerCase();
  }

  phone(field: string, opts: { optional?: boolean } = {}): string | undefined {
    const value = this.text(field, 'Phone number', 7, 20, opts);
    if (value && !this.errors[field] && !/^[+0-9 ()-]+$/.test(value)) {
      this.errors[field] = 'Enter a valid phone number.';
    }
    return value;
  }

  id(field: string, label: string, opts: { optional?: boolean } = {}): string | undefined {
    const value = this.text(field, label, 1, 128, opts);
    if (value && !this.errors[field] && !/^[A-Za-z0-9_-]+$/.test(value))
      this.errors[field] = `${label} is invalid.`;
    return value;
  }

  /** Throws a 400 listing every invalid field. */
  check(): void {
    if (Object.keys(this.errors).length)
      throw badRequest('Some fields need attention.', this.errors);
  }
}

/** Trims, normalises line endings and strips control characters (keeps newlines and tabs). */
export function clean(value: string): string {
  return (
    value
      .replace(/\r\n?/g, '\n')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
  );
}
