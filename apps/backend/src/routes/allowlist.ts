import type { Express, RequestHandler, Router } from "express";

export interface RouteEntry {
  method: string;
  path: string;
  middlewares: RequestHandler[];
}

export interface AllowlistedRoute {
  method: string;
  path: string;
  reason: string;
}

/**
 * Explicit allowlist of routes that intentionally skip the live on-chain
 * `requireActiveIdentity` check. Every registered Express route must either
 * include `requireActiveIdentity` in its middleware chain OR appear here.
 */
export const ZERO_TRUST_ALLOWLIST: AllowlistedRoute[] = [
  { method: "GET", path: "/health", reason: "Public health check for database and chain status" },
  { method: "GET", path: "/api/stats", reason: "Public aggregate counts for TrustChain landing page (no PII)" },
  { method: "GET", path: "/api/auth/nonce", reason: "Pre-authentication SIWE nonce issuance" },
  { method: "POST", path: "/api/auth/verify", reason: "SIWE signature verification and login" },
  { method: "POST", path: "/api/auth/refresh", reason: "Refresh token rotation (pending users may also refresh)" },
  { method: "POST", path: "/api/auth/logout", reason: "Sign-out revocation must remain available to any session" },
  { method: "POST", path: "/api/users/register-intent", reason: "Pre-registration off-chain profile creation" },
  { method: "GET", path: "/api/users/me", reason: "JWT-only so Pending users can read their own profile" },
  {
    method: "POST",
    path: "/api/users/sync",
    reason: "JWT-only idempotent chain event index backfill (available right after registerIdentity while Pending)",
  },
  {
    method: "GET",
    path: "/api/delegation/verify/:token",
    reason: "Public delegated credential verification for external verifiers",
  },
];

function joinPaths(prefix: string, routePath: string): string {
  const cleanPrefix = prefix === "/" ? "" : prefix.replace(/\/+$/, "");
  const cleanRoute = routePath === "/" ? "" : routePath.startsWith("/") ? routePath : `/${routePath}`;
  const full = `${cleanPrefix}${cleanRoute}`;
  return full || "/";
}

interface ExpressLayer {
  name?: string;
  route?: {
    path: string | string[];
    methods: Record<string, boolean>;
    stack: Array<{ handle: RequestHandler }>;
  };
  handle?: {
    stack?: ExpressLayer[];
  };
}

/**
 * Enumerates every registered route in an Express 5 application by walking
 * `app.router.stack` and mapping each mounted Router back to its prefix.
 * Throws if an unmapped sub-router is detected so no route can hide.
 */
export function enumerateRegisteredRoutes(
  app: Express,
  mountedRouters: ReadonlyArray<readonly [string, Router]>
): RouteEntry[] {
  const routerPrefixMap = new Map<unknown, string>(mountedRouters.map(([prefix, router]) => [router, prefix]));
  const rootRouter = (app as unknown as { router?: { stack?: ExpressLayer[] } }).router;
  if (!rootRouter?.stack) {
    throw new Error("Express app router stack is unavailable");
  }

  const routes: RouteEntry[] = [];

  for (const layer of rootRouter.stack) {
    if (layer.route) {
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const middlewares = layer.route.stack.map((s) => s.handle);
      for (const path of paths) {
        for (const [method, enabled] of Object.entries(layer.route.methods)) {
          if (enabled) {
            routes.push({ method: method.toUpperCase(), path, middlewares });
          }
        }
      }
      continue;
    }

    if (layer.name === "router" && layer.handle?.stack) {
      const prefix = routerPrefixMap.get(layer.handle);
      if (!prefix) {
        throw new Error("Detected mounted router missing from mountedRouters registry");
      }

      for (const subLayer of layer.handle.stack) {
        if (!subLayer.route) continue;
        const paths = Array.isArray(subLayer.route.path) ? subLayer.route.path : [subLayer.route.path];
        const middlewares = subLayer.route.stack.map((s) => s.handle);
        for (const subPath of paths) {
          const fullPath = joinPaths(prefix, subPath);
          for (const [method, enabled] of Object.entries(subLayer.route.methods)) {
            if (enabled) {
              routes.push({ method: method.toUpperCase(), path: fullPath, middlewares });
            }
          }
        }
      }
    }
  }

  return routes;
}
