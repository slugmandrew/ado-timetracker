import { describe, expect, it } from "vitest";
import { todayLocal } from "./date";

describe("todayLocal", () => {
  it("returns an ISO calendar date", () => {
    expect(todayLocal(new Date("2026-08-09T12:30:00Z"))).toMatch(/^2026-08-09$/);
  });
});
