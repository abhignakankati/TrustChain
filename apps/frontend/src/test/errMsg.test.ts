import { describe, it, expect } from "vitest";
import { errMsg } from "@/hooks/useIdentity";

describe("errMsg", () => {
  it("unwraps nested Ethers coalesce errors and explains MetaMask nonce resets", () => {
    const err = {
      shortMessage: "could not coalesce error",
      info: {
        error: {
          code: -32000,
          message: "Nonce too high. Expected nonce to be 0 but got 3.",
        },
      },
    };

    const msg = errMsg(err);
    expect(msg).toContain("Nonce too high. Expected nonce to be 0 but got 3.");
    expect(msg).toContain("Clear activity tab data");
    expect(msg).not.toBe("could not coalesce error");
  });
});
