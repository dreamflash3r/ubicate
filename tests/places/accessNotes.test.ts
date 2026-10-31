import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ACCESS_NOTES, getAccessNote } from "@/lib/places/accessNotes";

describe("accessNotes", () => {
  it("devuelve la nota de un lugar y null para uno sin nota", () => {
    expect(getAccessNote("BANO10")?.text).toContain("Achoclonados");
    expect(getAccessNote("NO_EXISTE")).toBeNull();
    expect(getAccessNote(undefined)).toBeNull();
  });

  it("cada identificador existe en los datos de lugares", () => {
    const dir = join(__dirname, "../../prisma/data");
    const ids = new Set<string>();
    for (const f of ["places.json", "newPlaces.json"]) {
      for (const ft of JSON.parse(readFileSync(join(dir, f), "utf8")).features) ids.add(ft.properties.identifier);
    }
    for (const id of Object.keys(ACCESS_NOTES)) expect(ids.has(id), id).toBe(true);
  });
});
