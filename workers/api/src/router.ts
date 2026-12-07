import type { Env } from './env';
import { notFound, HttpError } from './http';

export interface RouteContext {
  request: Request;
  env: Env;
  ctx: ExecutionContext;
  params: Record<string, string>;
  url: URL;
}
export type Handler = (c: RouteContext) => Promise<Response>;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}

/** Minimal method + path router: `/files/:id` style params, no dependencies. */
export class Router {
  private readonly routes: Route[] = [];

  on(method: 'GET' | 'POST', path: string, handler: Handler): this {
    const keys: string[] = [];
    const source = path.replace(/:([a-zA-Z]+)/g, (_, key: string) => {
      keys.push(key);
      return '([^/]+)';
    });
    this.routes.push({ method, pattern: new RegExp(`^${source}/?$`), keys, handler });
    return this;
  }

  async handle(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    let pathMatched = false;
    for (const route of this.routes) {
      const match = route.pattern.exec(url.pathname);
      if (!match) continue;
      pathMatched = true;
      if (route.method !== request.method) continue;
      const params = Object.fromEntries(
        route.keys.map((k, i) => [k, decodeURIComponent(match[i + 1])]),
      );
      return route.handler({ request, env, ctx, params, url });
    }
    if (pathMatched) throw new HttpError(405, 'method_not_allowed', 'Method not allowed.');
    throw notFound();
  }
}
