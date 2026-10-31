export interface SearchNeighbor {
  to: number;
  length: number;
}

// Cola de prioridad mínima como heap binario: [prioridad, nodo].
class MinHeap {
  private items: Array<[number, number]> = [];

  get size(): number {
    return this.items.length;
  }

  push(priority: number, node: number): void {
    const items = this.items;
    items.push([priority, node]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent][0] <= items[i][0]) break;
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }

  pop(): [number, number] | undefined {
    const items = this.items;
    if (items.length === 0) return undefined;
    const top = items[0];
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let smallest = i;
        if (l < items.length && items[l][0] < items[smallest][0]) smallest = l;
        if (r < items.length && items[r][0] < items[smallest][0]) smallest = r;
        if (smallest === i) break;
        [items[smallest], items[i]] = [items[i], items[smallest]];
        i = smallest;
      }
    }
    return top;
  }
}

/**
 * A* de `start` a `goal`. `heuristic` debe subestimar la distancia restante (la línea recta lo hace).
 * Devuelve los nodos del camino (incluidos los extremos) o null si no hay conexión.
 */
export function aStar(
  nodeCount: number,
  neighbors: (node: number) => Iterable<SearchNeighbor>,
  start: number,
  goal: number,
  heuristic: (node: number) => number,
): { path: number[]; length: number } | null {
  const best = new Array<number>(nodeCount).fill(Infinity);
  const cameFrom = new Array<number>(nodeCount).fill(-1);
  const closed = new Array<boolean>(nodeCount).fill(false);
  const open = new MinHeap();

  best[start] = 0;
  open.push(heuristic(start), start);

  while (open.size > 0) {
    const [, current] = open.pop()!;
    if (closed[current]) continue;
    if (current === goal) {
      const path = [current];
      for (let n = current; cameFrom[n] !== -1; n = cameFrom[n]) path.push(cameFrom[n]);
      return { path: path.reverse(), length: best[current] };
    }
    closed[current] = true;

    for (const { to, length } of neighbors(current)) {
      if (closed[to]) continue;
      const candidate = best[current] + length;
      if (candidate < best[to]) {
        best[to] = candidate;
        cameFrom[to] = current;
        open.push(candidate + heuristic(to), to);
      }
    }
  }

  return null;
}
