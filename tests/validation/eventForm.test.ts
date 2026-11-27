import { describe, expect, it } from "vitest";

import { validateEventForm } from "@/lib/validation/eventForm";

const ok = { name: "Charla", startDate: "2026-12-01T10:00", endDate: "2026-12-01T12:00", locations: [] };

describe("validateEventForm", () => {
  it("accepts a valid event", () => expect(validateEventForm(ok)).toBeNull());
  it("requires a name", () => expect(validateEventForm({ ...ok, name: "  " })).toMatch(/nombre/));
  it("requires both dates", () => {
    expect(validateEventForm({ ...ok, startDate: "" })).toMatch(/inicio/);
    expect(validateEventForm({ ...ok, endDate: "" })).toMatch(/término/);
  });
  it("rejects end before start", () =>
    expect(validateEventForm({ ...ok, endDate: "2026-12-01T09:00" })).toMatch(/terminar antes/));
  it("rejects showFrom after start", () =>
    expect(validateEventForm({ ...ok, showFrom: "2026-12-02T00:00" })).toMatch(/antes de que empiece/));
  it("checks new locations", () => {
    expect(validateEventForm({ ...ok, locations: [{ type: "new", name: "", pins: [1] }] })).toMatch(/nombre/);
    expect(validateEventForm({ ...ok, locations: [{ type: "new", name: "Sala", pins: [] }] })).toMatch(/mapa/);
    expect(validateEventForm({ ...ok, locations: [{ type: "existing" }] })).toBeNull();
  });
});
