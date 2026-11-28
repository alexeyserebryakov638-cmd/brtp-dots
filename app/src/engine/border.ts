/**
 * Проверка границы новой территории.
 *
 * Реализует часть 1 задания: порядок ошибок и их формулировки совпадают
 * с требованиями Codeforces (Not neighbors, No point, Different colors,
 * Self-intersection, Duplicate, Inside).
 */
import type { BorderCheck, Cell, Coord, Territory } from "./types";
import {
  borderPartlyInside,
  hasSelfIntersection,
  isNeighbor,
  polygonInside,
  sameBorder,
} from "./geometry";
import { isInsideBoard } from "./board";

export type Grid = Cell[][];

/** Цвет точек границы либо null, если на границе есть пустое пересечение. */
export function borderColor(grid: Grid, border: Coord[]): "R" | "B" | null {
  let color: "R" | "B" | null = null;
  for (const p of border) {
    const cell = isInsideBoard(grid.length - 1, p) ? grid[p.y][p.x] : null;
    if (cell === null) return null;
    if (color === null) color = cell;
  }
  return color;
}

/** Есть ли на границе точки обоих цветов. */
export function hasMixedColors(grid: Grid, border: Coord[]): boolean {
  const colors = new Set<string>();
  for (const p of border) {
    if (!isInsideBoard(grid.length - 1, p)) continue;
    const cell = grid[p.y][p.x];
    if (cell) colors.add(cell);
  }
  return colors.size > 1;
}



/**
 * Проверяет предлагаемую границу.
 * Возвращает либо код первой (по приоритету) ошибки, либо список номеров
 * территорий, попавших внутрь.
 *
 * Grid = Cell[][]
 * Territory.border = Coord[]
 * BorderCheck = { ok: true, inside: number[] } | { ok: false, error: string }
 *
 * Предполагается Coord = { x: number, y: number }, а доступ к сетке — grid[x][y].
 * Для битовых масок используется BigInt (n*n может быть > 31).
 */
export function validateBorder(grid: Grid, territories: Territory[], border: Coord[]) {
  const n = grid.length;
  const m = border.length;

  // ---- 0. Ранний выход ----
  if (m < 3) return { ok: false, error: 'Not neighbors' };

  // ---- 1. Кэш существующих территорий ----
  const cache = [];
  let total = 0n;

  for (const territory of territories) {
    const pts = territory.border;
    let dotsm = 0n;
    for (const p of pts) {
      dotsm |= 1n << BigInt(p.x * n + p.y);
    }
    const mask = computeInteriorMask(pts, dotsm, n);
    cache.push({ borderMask: dotsm, interiorMask: mask });
    total |= mask;
  }

  // ---- 2. Валидация первой точки ----
  const firstX = border[0].x;
  const firstY = border[0].y;
  if (firstX < 0 || firstX >= n || firstY < 0 || firstY >= n) {
    return { ok: false, error: 'No point' };
  }
  const firstCell = grid[firstY][firstX];
  if (firstCell == null) return { ok: false, error: 'No point' };
  const color = firstCell;

  // ---- 3. Обход остальных точек ----
  let dotsm = 1n << BigInt(firstX * n + firstY);
  const dotsSet = new Set([`${firstX},${firstY}`]);

  let prevX = firstX;
  let prevY = firstY;

  for (let i = 1; i < m; i++) {
    const { x, y } = border[i];

    // Сначала границы, потом сдвиг
    if (x < 0 || x >= n || y < 0 || y >= n) {
      return { ok: false, error: 'No point' };
    }
    dotsm |= 1n << BigInt(x * n + y);

    // Шахматное соседство
    if (Math.abs(x - prevX) > 1 || Math.abs(y - prevY) > 1) {
      return { ok: false, error: 'Not neighbors' };
    }

    const cell = grid[y][x];
    if (cell !== color) {
      if (cell == null) return { ok: false, error: 'No point' };
      return { ok: false, error: 'Different colors' };
    }

    if (dotsSet.has(`${x},${y}`)) {
      return { ok: false, error: 'Self-intersection' };
    }
    if (x !== prevX && y !== prevY) {
      if (dotsSet.has(`${x},${prevY}`) && dotsSet.has(`${prevX},${y}`)) {
        return { ok: false, error: 'Self-intersection' };
      }
    }

    if (total & (1n << BigInt(x * n + y))) {
      return { ok: false, error: 'Inside' };
    }

    dotsSet.add(`${x},${y}`);
    prevX = x;
    prevY = y;
  }

  // ---- 4. Замыкающее ребро: prev -> first ----
  if (Math.abs(firstX - prevX) > 1 || Math.abs(firstY - prevY) > 1) {
    return { ok: false, error: 'Not neighbors' };
  }

  // Цвет/nulls у first уже проверены. Остаётся self-intersection и Inside.
  if (firstX !== prevX && firstY !== prevY) {
    if (dotsSet.has(`${firstX},${prevY}`) && dotsSet.has(`${prevX},${firstY}`)) {
      return { ok: false, error: 'Self-intersection' };
    }
  }
  if (total & (1n << BigInt(firstX * n + firstY))) {
    return { ok: false, error: 'Inside' };
  }

  // ---- 5. Дубликат / вложенность ----
  for (const { borderMask, interiorMask } of cache) {
    if (dotsm === borderMask) {
      return { ok: false, error: 'Duplicate' };
    }
    if ((dotsm & (borderMask | interiorMask)) === dotsm) {
      return { ok: false, error: 'Inside' };
    }
  }

  // ---- 6. Внутренность новой территории ----
  const newMask = computeInteriorMask(border, dotsm, n);

  // ---- 7. Кто оказался внутри ----
  const inside = [];
  for (let k = 0; k < cache.length; k++) {
    const combined = cache[k].borderMask | cache[k].interiorMask;
    if ((combined & (dotsm | newMask)) === combined) {
      inside.push(k + 1);
    }
  }

  return { ok: true, inside };
}

function computeInteriorMask(dots: Coord[], dotsm: bigint, n: number) {
  const m = dots.length;
  if (m === 0) return 0n;

  // O(1) поиск индекса вместо findIndex
  const indexOf = new Map<string, number>();
  for (let i = 0; i < m; i++) {
    indexOf.set(`${dots[i].x},${dots[i].y}`, i);
  }

  const p = Array.from({ length: n }, () => new Array(n).fill(0));
  let mask = 0n;

  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      const a = indexOf.get(`${x},${y}`);
      if (a !== undefined) {
        const prev = dots[(a - 1 + m) % m];
        const next = dots[(a + 1) % m];
        const xl = prev.x - x;
        const xr = next.x - x;

        if (xl * xr === 0) {
          if (y === 0) {
            if (xl + xr === 1) p[x][0] = 1;
          } else {
            p[x][y] = xl + xr === 1 ? p[x][y - 1] + 1 : p[x][y - 1];
          }
        } else if (xl * xr === -1) {
          p[x][y] = (y === 0 ? 0 : p[x][y - 1]) + 1;
        } else {
          if (y > 0) p[x][y] = p[x][y - 1];
        }
      } else if (y > 0) {
        p[x][y] = p[x][y - 1];
      }

      if (p[x][y] % 2 === 1) {
        mask |= 1n << BigInt(x * n + y);
      }
    }
  }

  mask &= ~dotsm;
  return mask;
}