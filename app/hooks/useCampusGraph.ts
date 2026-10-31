import { useQuery } from "@tanstack/react-query";

import { getCampusGraph, type WalkwayCampus } from "@/lib/routing";

/** Grafo de pasillos del campus, construido una sola vez y cacheado. `null` mientras carga o si no hay campus. */
export function useCampusGraph(campus: WalkwayCampus | null) {
  const { data } = useQuery({
    queryKey: ["walkway-graph", campus],
    queryFn: () => getCampusGraph(campus as WalkwayCampus),
    enabled: campus !== null,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return data ?? null;
}
