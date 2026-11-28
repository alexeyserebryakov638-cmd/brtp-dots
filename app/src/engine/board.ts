/**
 * Доска: точки на пересечениях клеток и работа с ними.
 */
import type { Cell, Color, Coord, GameState, Territory } from "./types";
import { isStrictlyInside, sameCoord } from "./geometry";

/** Пустая доска (size+1) x (size+1). */
export function createGrid(size: number): Cell[][] {
  return Array.from({ length: size + 1 }, () => Array<Cell>(size + 1).fill(null));
}

export function isInsideBoard(size: number, p: Coord): boolean {
  return Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.y >= 0 && p.x <= size && p.y <= size;
}

export function cellAt(state: GameState, p: Coord): Cell {
  if (!isInsideBoard(state.size, p)) return null;
  return state.grid[p.y][p.x];
}

export function isFree(state: GameState, p: Coord): boolean {
  return isInsideBoard(state.size, p) && state.grid[p.y][p.x] === null;
}

/** Ставит точку (возвращает новую доску, исходная не изменяется). */
export function withPoint(grid: Cell[][], p: Coord, color: Cell): Cell[][] {
  return grid.map((row, y) => row.map((cell, x) => (x === p.x && y === p.y ? color : cell)));
}

/** Свободные пересечения доски. */
export function freeCells(state: GameState): Coord[] {
  const result: Coord[] = [];
  for (let y = 0; y <= state.size; y += 1) {
    for (let x = 0; x <= state.size; x += 1) {
      if (state.grid[y][x] === null) result.push({ x, y });
    }
  }
  return result;
}

export function hasFreeCell(state: GameState): boolean {
  return state.grid.some((row) => row.some((cell) => cell === null));
}

/** Территория, внутри которой лежит точка (граница не считается внутренностью). */
export function territoryAt(territories: Territory[], p: Coord): Territory | null {
  for (const territory of territories) {
    if (isStrictlyInside(p, territory.border)) return territory;
  }
  return null;
}

/** Точек какой цвета больше всего на доске — используется для подсказок интерфейса. */
export function countPoints(grid: Cell[][]): Record<Color, number> {
  const result: Record<Color, number> = { R: 0, B: 0 };
  for (const row of grid) {
    for (const cell of row) {
      if (cell) result[cell] += 1;
    }
  }
  return result;
}

/** Координаты всех точек заданного цвета. */
export function pointsOfColor(grid: Cell[][], color: Color): Coord[] {
  const result: Coord[] = [];
  grid.forEach((row, y) => {
    row.forEach((cell, x) => {
      if (cell === color) result.push({ x, y });
    });
  });
  return result;
}

export function hasPoint(state: GameState, p: Coord, color: Color): boolean {
  return cellAt(state, p) === color;
}

export function samePoint(a: Coord | null, b: Coord | null): boolean {
  if (!a || !b) return false;
  return sameCoord(a, b);
}