import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type BrowserContext } from '@playwright/test';

const DIST = new URL('../../dist/', import.meta.url);

/** True for a GET, without body or query, of a file that the production build contains. */
function isOwnStaticRequest(url: URL, appOrigin: string): boolean {
  if (url.origin !== appOrigin || url.search !== '') return false;
  if (url.pathname === '/') return true;
  return existsSync(fileURLToPath(new URL(`.${url.pathname}`, DIST)));
}

/** Records console errors and every request that would break the "audio stays local" promise. */
function watch(context: BrowserContext, appOrigin: string, problems: string[]): void {
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol === 'blob:' || url.protocol === 'data:') return;
    if (request.method() !== 'GET' || request.postDataBuffer() !== null) {
      problems.push(`request with a method or body: ${request.method()} ${url.href}`);
    } else if (!isOwnStaticRequest(url, appOrigin)) {
      problems.push(`request outside the app's static files: ${url.href}`);
    }
  });
  context.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  context.on('weberror', (error) => problems.push(`page error: ${error.error().message}`));
  context.on('page', (page) => {
    page.on('websocket', (socket) => problems.push(`websocket: ${socket.url()}`));
  });
}

interface Fixtures {
  problems: string[];
  /** A second visitor with its own, empty storage, watched like the first one. */
  newVisitor: () => Promise<BrowserContext>;
}

export const test = base.extend<Fixtures>({
  problems: [
    async ({ context, baseURL }, provide) => {
      const problems: string[] = [];
      watch(context, new URL(baseURL!).origin, problems);
      await provide(problems);
      expect(problems, 'console errors and unexpected requests').toEqual([]);
    },
    { auto: true },
  ],
  newVisitor: async ({ browser, baseURL, problems }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async () => {
      const context = await browser.newContext({ baseURL, locale: 'en-US' });
      watch(context, new URL(baseURL!).origin, problems);
      contexts.push(context);
      return context;
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});

export { expect };
