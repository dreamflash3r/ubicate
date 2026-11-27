import { describe, expect, it } from "vitest";

import { describePlace, describeResults, prioritizeCampus } from "@/lib/search/describePlace";
import type { Feature } from "@/lib/types";

const f = (identifier: string, name: string, extra: Partial<Feature["properties"]> = {}): Feature =>
  ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [0, 0] },
    properties: { identifier, name, information: "", categories: ["bathroom"], campus: "SJ", faculties: [], ...extra },
  }) as Feature;

const building = f("EDIF_H", "Edificio H", { categories: ["faculty"] });
const byId = new Map([["EDIF_H", building]]);

describe("describePlace", () => {
  it("lists building, floor and campus", () => {
    const text = describePlace(f("b1", "Baño", { faculties: ["EDIF_H"], floors: [2] }), byId);
    expect(text).toContain("Edificio H");
    expect(text).toContain("Piso 2");
  });

  it("works without building or floor", () => {
    expect(describePlace(f("b2", "Baño"), byId)).not.toContain("Piso");
  });

  it("ignores an area with the same name as the place itself", () => {
    const self = f("EDIF_H", "Baño", { faculties: ["EDIF_H"] });
    expect(describePlace(self, new Map([["EDIF_H", self]]))).not.toContain("Baño");
  });
});

describe("describeResults", () => {
  it("numbers results that would look identical", () => {
    const out = describeResults([f("a", "Baño"), f("b", "Baño")], byId);
    expect(out[0]).toContain("n.º 1");
    expect(out[1]).toContain("n.º 2");
  });

  it("leaves distinguishable results alone", () => {
    const out = describeResults([f("a", "Baño", { floors: [1] }), f("b", "Baño", { floors: [2] })], byId);
    expect(out.join("|")).not.toContain("n.º");
  });
});

describe("prioritizeCampus", () => {
  const sj = (id: string) => f(id, "Baño", { campus: "SJ" });
  const cc = (id: string) => f(id, "Baño", { campus: "CC" });

  it("puts the current campus first, keeping relevance order inside each group", () => {
    const { sorted, firstOtherIndex } = prioritizeCampus([cc("1"), sj("2"), cc("3"), sj("4")], "SJ");
    expect(sorted.map((x) => x.properties.identifier)).toEqual(["2", "4", "1", "3"]);
    expect(firstOtherIndex).toBe(2);
  });

  it("shows no separator when only one group exists", () => {
    expect(prioritizeCampus([sj("1"), sj("2")], "SJ").firstOtherIndex).toBe(-1);
    expect(prioritizeCampus([cc("1")], "SJ").firstOtherIndex).toBe(-1);
  });

  it("leaves order alone without a known campus", () => {
    const list = [cc("1"), sj("2")];
    expect(prioritizeCampus(list, null)).toEqual({ sorted: list, firstOtherIndex: -1 });
  });
});

describe("describePlace with current campus", () => {
  it("omits the campus name for the current campus only", () => {
    const here = describePlace(f("a", "Baño", { campus: "SJ", floors: [1] }), byId, "SJ");
    const there = describePlace(f("b", "Baño", { campus: "CC", floors: [1] }), byId, "SJ");
    expect(here).toBe("Piso 1");
    expect(there).toContain("Piso 1 ·");
  });
});
