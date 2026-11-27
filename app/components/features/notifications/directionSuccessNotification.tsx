import { use } from "react";

import * as Icons from "@/app/components/ui/icons/icons";
import { useDirections } from "@/app/context/directionsCtx";
import { NotificationContext } from "@/app/context/notificationCtx";
import { amenityCategoryOf } from "@/lib/routing/nearby";
import { CATEGORIES, CategoryToDisplayName } from "@/lib/types";

import StairsIcon from "../../ui/icons/stairsIcon";

interface DirectionSuccessNotificationProps {
  distance?: number;
  placeName?: string;
  /** Si viene, el texto dice "desde X" en vez de asumir que la persona está en el punto de partida. */
  originName?: string;
  /** Avisos extra bajo el tiempo (p. ej. que un tramo pasa por una escalera). */
  notices?: string[];
  /** Nombres de las paradas intermedias, en orden. */
  stopNames?: string[];
  /** Se llama al cerrar la notificación, p. ej. para borrar la ruta del mapa. */
  onClose?: () => void;
  children?: React.ReactNode;
}

export default function DirectionSuccessNotification({
  distance,
  placeName,
  originName,
  notices,
  stopNames,
  onClose,
  children,
}: DirectionSuccessNotificationProps) {
  const { clearNotification, clearAllCodes } = use(NotificationContext);
  const { nearby, nearbyFilter, toggleNearbyCategory, visibleNearby } = useDirections();

  // Una pastilla por tipo de lugar que hay en el camino (Baño, Comida…), en orden de aparición.
  const nearbyCategories = [
    ...new Set(nearby.map((f) => amenityCategoryOf(f.properties.categories)).filter((c): c is string => c !== null)),
  ];

  // Calculate walking time if distance is available
  const walkingTimeMinutes = distance ? Math.ceil(distance / 83.33) : null;

  return (
    <div className="w-full pointer-events-auto bg-primary px-4 py-3 rounded-lg shadow-lg space-y-4 text-white">
      <div className="flex w-full items-center justify-between">
        <div className="flex items-center space-x-2">
          <Icons.Directions className="w-7 h-7" />
          <h1 className="font-bold">En Ruta a {placeName}</h1>
        </div>
        <button
          className="bg-accent flex items-center rounded-full hover:bg-secondary cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ml-auto"
          aria-label="Cerrar menú"
          onClick={() => {
            clearNotification();
            clearAllCodes();
            onClose?.();
          }}
        >
          <Icons.Close />
        </button>
      </div>

      <div className="flex-grow">
        {distance && placeName ? (
          <div className="space-y-2">
            <p className="font-light">
              {originName ? (
                <>
                  Desde <span className="font-bold">{originName}</span> son{" "}
                  <span className="font-bold">{walkingTimeMinutes} minutos</span> caminando
                </>
              ) : (
                <>
                  Estás a <span className="font-bold">{walkingTimeMinutes} minutos</span> de esta ubicación
                </>
              )}
            </p>
            {stopNames && stopNames.length > 0 ? (
              <p className="rounded-md bg-background/15 px-2 py-1.5 text-sm font-medium" role="note">
                Paradas: {stopNames.map((name, i) => `${i + 1}. ${name}`).join(" · ")}
              </p>
            ) : null}
            {notices?.map((notice) => (
              <p
                key={notice}
                className="flex items-center gap-2 rounded-md bg-background/15 px-2 py-1.5 text-sm font-medium"
                role="note"
              >
                <StairsIcon className="h-5 w-5 shrink-0" />
                <span>{notice}</span>
              </p>
            ))}
            {nearby.length > 0 ? (
              <div
                className="space-y-1.5 rounded-md bg-background/15 px-2 py-1.5 text-sm"
                role="group"
                aria-label="Lugares en el camino"
              >
                <p className="font-medium">
                  En el camino: {visibleNearby.map((f) => f.properties.name).join(", ") || "nada de este tipo"}
                </p>
                {nearbyCategories.length > 1 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {nearbyCategories.map((c) => {
                      const active = nearbyFilter.has(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleNearbyCategory(c)}
                          className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-white ${
                            active
                              ? "border-white bg-white text-primary"
                              : "border-white/60 text-white hover:bg-white/15"
                          }`}
                        >
                          {CategoryToDisplayName.get(c as CATEGORIES) ?? c}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
