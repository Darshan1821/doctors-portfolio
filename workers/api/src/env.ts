/** Bindings, vars and secrets (wrangler.jsonc). Optional entries degrade gracefully when unset. */
export interface Env {
  CACHE: KVNamespace;

  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS: string;
  ALLOWED_ORIGIN_PATTERN?: string;
  SITE_URL: string;
  EMAIL_DAILY_CAP?: string;
  GITHUB_REPO?: string;
  /** `meet`: Google Meet links from the clinic calendar (needs scope calendar.events); anything else: Jitsi rooms. */
  MEETING_PROVIDER?: string;

  /** Local development only: talk to the Firestore emulator and accept unsigned emulator ID tokens. */
  FIRESTORE_EMULATOR_HOST?: string;
  AUTH_EMULATOR?: string;
  /** Local development only: Auth emulator host (e.g. 127.0.0.1:9099) for claims/user admin. */
  AUTH_EMULATOR_HOST?: string;

  GCP_SA_EMAIL?: string;
  GCP_SA_PRIVATE_KEY?: string;
  TURNSTILE_SECRET?: string;
  /** OAuth client + refresh token of the clinic's own Google account (scopes: gmail.send, drive.file; calendar.events for Meet links). */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
  /** The clinic Gmail address that emails are sent from. */
  GMAIL_SENDER?: string;
  /** Optional: Drive folder id for private files; created on first upload when unset. */
  DRIVE_FOLDER_ID?: string;
  ADMIN_NOTIFY_EMAIL?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  GITHUB_TOKEN?: string;
}
