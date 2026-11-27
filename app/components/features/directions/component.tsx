import { useDirections } from "@/app/context/directionsCtx";

import NearbyOnRouteMarkers from "./NearbyOnRouteMarkers";
import RouteEndpointMarkers from "./RouteEndpointMarkers";
import RouteLayer from "./routeLayer";

export default function DirectionsComponent() {
  const { route, visibleNearby, endpoints } = useDirections();

  return route ? (
    <>
      <RouteLayer route={route} />
      <NearbyOnRouteMarkers places={visibleNearby} />
      {endpoints ? (
        <RouteEndpointMarkers origin={endpoints.origin} destination={endpoints.destination} stops={endpoints.stops} />
      ) : null}
    </>
  ) : null;
}
