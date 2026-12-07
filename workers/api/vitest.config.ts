import { defineConfig } from 'vitest/config';

// Unit tests run in Node 24, which has the same WebCrypto/fetch/Request APIs the
// Worker uses. KV and R2 are replaced by in-memory fakes (test/fakes.ts).
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
