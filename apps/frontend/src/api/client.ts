import type { z } from "zod";
import { api } from "@/lib/api";

export const IS_DEMO_MODE = import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === "true";

/**
 * Validates an API response against a Zod schema at the network boundary.
 * Throws a readable error if the backend contract drifts.
 */
export function parseResponse<T extends z.ZodTypeAny>(
  schema: T,
  payload: unknown,
  endpointLabel: string
): z.infer<T> {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new Error(`Unexpected response format from ${endpointLabel}`);
  }
  return result.data;
}

export { api };
