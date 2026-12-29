import { describe, expect, it } from "vitest";
import { insidePath } from "../../src/native";

describe("links into the phone app", () => {
  it("opens sign-in returns and invites", () => {
    expect(insidePath("app.waylore://auth/callback?code=abc&state=x")).toBe("/callback?code=abc&state=x");
    expect(insidePath("app.waylore://app/join/0a1b2c")).toBe("/join/0a1b2c");
  });
  it("opens nothing else", () => {
    for (const link of ["app.waylore://app/me", "app.waylore://auth/callback", "app.waylore://app/join/../me", "javascript:alert(1)", "nonsense"]) expect(insidePath(link)).toBeNull();
  });
});
