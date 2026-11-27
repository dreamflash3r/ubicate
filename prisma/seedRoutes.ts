import fs from "node:fs";
import path from "node:path";

import type { Prisma, PrismaClient } from "../generated/prisma/client";

type RouteSeedFeature = {
  geometry: { type: "LineString"; coordinates: [number, number][] };
  properties: {
    identifier: string;
    name: string;
    information?: string;
    campus?: string;
    color?: string | null;
    enabled?: boolean;
    placeIds: string[];
  };
};

const ROUTES_FILE = path.resolve(process.cwd(), "prisma", "data", "routes.json");

/**
 * Carga las rutas de ejemplo de prisma/data/routes.json (se generan con scripts/build-routes.ts).
 * Es idempotente: crea o reemplaza cada ruta por su id y no toca nada más, así sirve tanto dentro del
 * seed completo como sobre una BD que ya tiene datos (`npm run db:seed-routes`).
 * Las paradas que no existan como lugar se omiten (la FK rechazaría la ruta entera).
 */
export async function seedRoutes(prisma: PrismaClient): Promise<number> {
  if (!fs.existsSync(ROUTES_FILE)) return 0;
  const features = (JSON.parse(fs.readFileSync(ROUTES_FILE, "utf8")) as { features: RouteSeedFeature[] }).features;

  const campusIds = new Set((await prisma.campus.findMany({ select: { id: true } })).map((c) => c.id));
  let count = 0;

  for (const { properties, geometry } of features) {
    const existing = new Set(
      (await prisma.place.findMany({ where: { id: { in: properties.placeIds } }, select: { id: true } })).map(
        (p) => p.id,
      ),
    );
    const missing = properties.placeIds.filter((id) => !existing.has(id));
    if (missing.length > 0)
      console.warn(`Ruta ${properties.identifier}: paradas inexistentes omitidas: ${missing.join(", ")}`);

    const n = geometry.coordinates.length;
    const data = {
      name: properties.name,
      information: properties.information ?? "",
      campusId: properties.campus && campusIds.has(properties.campus) ? properties.campus : null,
      color: properties.color ?? null,
      enabled: properties.enabled ?? true,
      geometryType: "LineString" as const,
      geometry: JSON.parse(JSON.stringify(geometry)) as Prisma.InputJsonValue,
      // Mismo criterio que la app: el centroide de los vértices, para que el panel sepa dónde encuadrar.
      longitude: geometry.coordinates.reduce((s, c) => s + c[0], 0) / n,
      latitude: geometry.coordinates.reduce((s, c) => s + c[1], 0) / n,
    };

    await prisma.routePlace.deleteMany({ where: { routeId: properties.identifier } });
    await prisma.route.upsert({
      where: { id: properties.identifier },
      create: { id: properties.identifier, ...data },
      update: data,
    });
    await prisma.routePlace.createMany({
      data: properties.placeIds
        .filter((id) => existing.has(id))
        .map((placeId) => ({ routeId: properties.identifier, placeId })),
      skipDuplicates: true,
    });
    count++;
  }
  return count;
}
