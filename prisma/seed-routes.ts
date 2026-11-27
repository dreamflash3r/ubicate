/**
 * Agrega (o actualiza) solo las rutas de ejemplo en una BD que ya tiene datos, sin borrar nada:
 *   npm run db:seed-routes
 */
import { prisma } from "../lib/prisma";

import { seedRoutes } from "./seedRoutes";

seedRoutes(prisma)
  .then((n) => console.log(`Rutas cargadas: ${n}`))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
