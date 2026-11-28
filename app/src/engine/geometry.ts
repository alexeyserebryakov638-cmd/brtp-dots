/**
 * Геометрия замкнутых ломаных на решётке точек.
 * Все функции чистые и не зависят от состояния партии.
 */
import type { Coord } from "./types";

/** Точка на отрезке (включая концы), отсечение по eps. */
const EPS = 1e-9;

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y;
}

export function coordKey(p: Coord): string {
  return `${p.x},${p.y}`;
}

/**
 * Соседние точки: расстояние ровно одна клетка по горизонтали,
 * вертикали или диагонали (расстояние Чебышёва равно 1).
 */
export function isNeighbor(a: Coord, b: Coord): boolean {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.max(dx, dy) === 1;
}

function cross(o: Coord, a: Coord, b: Coord): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function onSegment(a: Coord, b: Coord, p: Coord): boolean {
  return (
    Math.abs(cross(a, b, p)) < EPS &&
    p.x >= Math.min(a.x, b.x) - EPS &&
    p.x <= Math.max(a.x, b.x) + EPS &&
    p.y >= Math.min(a.y, b.y) - EPS &&
    p.y <= Math.max(a.y, b.y) + EPS
  );
}

/**
 * Пересекаются ли отрезки [a,b] и [c,d] (в том числе в общей точке
 * или при частичном наложении).
 */
export function segmentsIntersect(a: Coord, b: Coord, c: Coord, d: Coord): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);

  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
      ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) {
    return true;
  }
  return onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b);
}

/** Самопересечения границы: без учёта соседних по обходу отрезков. */
export function hasSelfIntersection(border: Coord[]): boolean {
  const n = border.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i += 1) {
    const a = border[i];
    const b = border[(i + 1) % n];
    for (let j = i + 1; j < n; j += 1) {
      if (j === i + 1) continue;
      if (i === 0 && j === n - 1) continue;
      const c = border[j];
      const d = border[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

/** Лежит ли точка строго на границе многоугольника. */
export function isOnBoundary(p: Coord, border: Coord[]): boolean {
  const n = border.length;
  for (let i = 0; i < n; i += 1) {
    if (onSegment(border[i], border[(i + 1) % n], p)) return true;
  }
  return false;
}

/** Лежит ли точка строго внутри многоугольника (граница не считается внутренностью). */
export function isStrictlyInside(p: Coord, border: Coord[]): boolean {
  if (isOnBoundary(p, border)) return false;
  let inside = false;
  const n = border.length;
  for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
    const a = border[i];
    const b = border[j];
    const straddles = (a.y > p.y) !== (b.y > p.y);
    if (straddles && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Площадь многоугольника по формуле шнурков.
 * Диагональный шаг даёт вклад 0.5 — площадь считается в клетках поля.
 */
export function polygonArea(border: Coord[]): number {
  let sum = 0;
  const n = border.length;
  for (let i = 0; i < n; i += 1) {
    const a = border[i];
    const b = border[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/** Совпадают ли две границы с точностью до начальной точки и направления обхода. */
export function sameBorder(a: Coord[], b: Coord[]): boolean {
  if (a.length !== b.length) return false;
  const n = a.length;
  let start = -1;
  for (let i = 0; i < n; i += 1) {
    if (sameCoord(a[0], b[i])) {
      start = i;
      break;
    }
  }
  if (start < 0) return false;

  for (const direction of [1, -1]) {
    let matches = true;
    for (let i = 0; i < n; i += 1) {
      const index = (start + direction * i + n * 2) % n;
      if (!sameCoord(a[i], b[index])) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

/**
 * Есть ли у границы точка или часть, лежащая строго внутри другой границы.
 * Проверяются вершины и середины рёбер: середина ловит случай, когда
 * ребро проходит внутри, а его концы лежат на чужой границе.
 */
export function borderPartlyInside(border: Coord[], other: Coord[]): boolean {
  const n = border.length;
  for (let i = 0; i < n; i += 1) {
    const a = border[i];
    const b = border[(i + 1) % n];
    if (isStrictlyInside(a, other)) return true;
    const mid: Coord = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (isStrictlyInside(mid, other)) return true;
  }
  return false;
}

/**
 * Лежит ли многоугольник inner внутри outer. Вершины inner не должны выходить
 * за outer, а внутренность inner должна попадать внутрь outer. Второе условие
 * проверяется центром тяжести и серединами рёбер: в задании есть территория,
 * у которой все вершины лежат на новой границе, но сама она внутри.
 */
export function polygonInside(outer: Coord[], inner: Coord[]): boolean {
  for (const p of inner) {
    if (!isInsideOrOnBorder(p, outer)) return false;
  }

  const center = centroid(inner);
  if (isStrictlyInside(center, outer)) return true;

  for (let i = 0; i < inner.length; i += 1) {
    const a = inner[i];
    const b = inner[(i + 1) % inner.length];
    const mid: Coord = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (isStrictlyInside(mid, outer)) return true;
  }

  return inner.some((p) => isStrictlyInside(p, outer));
}

/** Среднее арифметическое вершин — точка внутри выпуклого многоугольника. */
function centroid(points: Coord[]): Coord {
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

/** Точка принадлежит многоугольнику (внутренность или граница). */
export function isInsideOrOnBorder(p: Coord, border: Coord[]): boolean {
  return isOnBoundary(p, border) || isStrictlyInside(p, border);
}

/**
 * Оставляет от многоугольника часть, лежащую в полуплоскости.
 * `inside` проверяет сторону, `intersect` — точку пересечения ребра с границей.
 */
function clipHalfPlane(
  polygon: Coord[],
  inside: (p: Coord) => boolean,
  intersect: (a: Coord, b: Coord) => Coord,
): Coord[] {
  if (polygon.length === 0) return polygon;
  const result: Coord[] = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const aInside = inside(a);
    const bInside = inside(b);
    if (aInside) result.push(a);
    if (aInside !== bInside) result.push(intersect(a, b));
  }
  return result;
}

function intersectVertical(a: Coord, b: Coord, x: number): Coord {
  const t = (x - a.x) / (b.x - a.x);
  return { x, y: a.y + t * (b.y - a.y) };
}

function intersectHorizontal(a: Coord, b: Coord, y: number): Coord {
  const t = (y - a.y) / (b.y - a.y);
  return { x: a.x + t * (b.x - a.x), y };
}

/**
 * Площадь части многоугольника, попавшей в клетку [x, x+1] × [y, y+1].
 * Нужна для кладов: клетка считается захваченной целиком (площадь 1)
 * или наполовину (площадь 0,5), а простое касание углом ничего не даёт.
 */
export function polygonAreaInCell(border: Coord[], cell: Coord): number {
  let clipped = clipHalfPlane(border, (p) => p.x >= cell.x, (a, b) => intersectVertical(a, b, cell.x));
  clipped = clipHalfPlane(clipped, (p) => p.x <= cell.x + 1, (a, b) => intersectVertical(a, b, cell.x + 1));
  clipped = clipHalfPlane(clipped, (p) => p.y >= cell.y, (a, b) => intersectHorizontal(a, b, cell.y));
  clipped = clipHalfPlane(clipped, (p) => p.y <= cell.y + 1, (a, b) => intersectHorizontal(a, b, cell.y + 1));
  return clipped.length < 3 ? 0 : polygonArea(clipped);
}
