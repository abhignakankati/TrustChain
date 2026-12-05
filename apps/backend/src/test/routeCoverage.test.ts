import { describe, it, expect } from "vitest";
import { createApp, mountedRouters } from "../app.js";
import { enumerateRegisteredRoutes, ZERO_TRUST_ALLOWLIST } from "../routes/allowlist.js";
import { requireActiveIdentity } from "../middleware/auth.js";

describe("Zero Trust route coverage", () => {
  it("protects every registered route with requireActiveIdentity unless explicitly allowlisted", () => {
    const app = createApp();
    const routes = enumerateRegisteredRoutes(app, mountedRouters);

    expect(routes.length).toBeGreaterThan(0);

    const allowlistKeys = new Set(ZERO_TRUST_ALLOWLIST.map((entry) => `${entry.method} ${entry.path}`));
    const uncovered: string[] = [];

    for (const route of routes) {
      const key = `${route.method} ${route.path}`;
      const hasLiveCheck = route.middlewares.includes(requireActiveIdentity);
      const isAllowlisted = allowlistKeys.has(key);

      if (!hasLiveCheck && !isAllowlisted) {
        uncovered.push(key);
      }
      if (hasLiveCheck && isAllowlisted) {
        throw new Error(`Route ${key} has requireActiveIdentity but is also on ZERO_TRUST_ALLOWLIST`);
      }
    }

    expect(uncovered).toEqual([]);

    // Ensure the allowlist does not contain stale entries
    const registeredKeys = new Set(routes.map((route) => `${route.method} ${route.path}`));
    for (const entry of ZERO_TRUST_ALLOWLIST) {
      const key = `${entry.method} ${entry.path}`;
      expect(registeredKeys.has(key)).toBe(true);
    }
  });

  it("enforces requireActiveIdentity on read-only resource/credential/pending routes and keeps /api/users/me JWT-only", () => {
    const app = createApp();
    const routes = enumerateRegisteredRoutes(app, mountedRouters);
    const byKey = new Map(routes.map((r) => [`${r.method} ${r.path}`, r]));

    const mustHaveLiveCheck = [
      "GET /api/access/resources",
      "GET /api/access/resources/:resourceId",
      "GET /api/credentials/mine",
      "GET /api/credentials/issued",
      "GET /api/users/pending",
    ];

    for (const key of mustHaveLiveCheck) {
      const route = byKey.get(key);
      expect(route, `Expected route ${key} to exist`).toBeDefined();
      expect(route!.middlewares.includes(requireActiveIdentity), `Expected ${key} to use requireActiveIdentity`).toBe(
        true
      );
    }

    const meRoute = byKey.get("GET /api/users/me");
    expect(meRoute).toBeDefined();
    expect(meRoute!.middlewares.includes(requireActiveIdentity)).toBe(false);
  });
});
