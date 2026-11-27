import { describe, expect, it } from "vitest";

import { cleanPlaceForm, friendlyApiError, nextFreeFloor } from "@/lib/validation/placeForm";

const base = { name: "K203", information: "", categories: ["classroom"], floors: [1] as (number | "")[] };

describe("cleanPlaceForm", () => {
  it("quita pisos repetidos y vacíos (lo que antes rompía el envío)", () => {
    const r = cleanPlaceForm({ ...base, floors: [1, 1, "", 2, 1] }, { requireFloor: true });
    expect(r.ok).toBe(true);
    expect(r.data.floors).toEqual([1, 2]);
  });

  it("quita categorías vacías o repetidas", () => {
    const r = cleanPlaceForm({ ...base, categories: ["bath", "", "bath", "water"] }, { requireFloor: true });
    expect(r.data.categories).toEqual(["bath", "water"]);
  });

  it("pide lo que la persona debe decidir, en español", () => {
    const r = cleanPlaceForm({ name: "  ", information: "", categories: [""], floors: [""] }, { requireFloor: true });
    expect(r.ok).toBe(false);
    expect(r.errors.name).toMatch(/nombre/i);
    expect(r.errors.categories).toMatch(/categoría/i);
    expect(r.errors.floors).toMatch(/piso/i);
  });

  it("un polígono no necesita piso", () => {
    expect(cleanPlaceForm({ ...base, floors: [] }, { requireFloor: false }).ok).toBe(true);
  });
});

describe("nextFreeFloor", () => {
  it("elige el primer piso que no está en la lista", () => {
    expect(nextFreeFloor([])).toBe(1);
    expect(nextFreeFloor([1])).toBe(2);
    expect(nextFreeFloor([1, 2, 4, ""])).toBe(3);
  });
});

describe("friendlyApiError", () => {
  it("traduce los errores técnicos que reportaron los estudiantes", () => {
    expect(
      friendlyApiError(
        "Invalid `prisma.place.create()` invocation: Unique constraint failed on the fields: (`placeId`,`floorId`)",
      ),
    ).toMatch(/piso repetido/);
    expect(friendlyApiError("Invalid input: expected number, received string")).toMatch(/piso vacío/);
    expect(friendlyApiError("Invalid `prisma.place.create()` invocation: algo raro")).toMatch(/No pudimos guardar/);
  });

  it("deja pasar los mensajes que ya están en español", () => {
    expect(friendlyApiError("El lugar no está dentro de un campus")).toBe("El lugar no está dentro de un campus");
    expect(friendlyApiError(undefined)).toMatch(/error/i);
  });
});
