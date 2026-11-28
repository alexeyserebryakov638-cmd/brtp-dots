/**
 * Захват территории: стирание вложенных стен, перекраска точек, подсчёт площади.
 */
import type { Cell, Color, Coord, GameState, Outcome, Territory } from "./types";
import { isStrictlyInside, polygonArea, polygonAreaInCell, polygonInside } from "./geometry";

export interface CaptureResult {
  grid: Cell[][];
  territories: Territory[];
  /** Сколько чужих и своих территорий стёрто. */
  erased: number;
  /** Сколько точек соперника стало вашими. */
  converted: number;
  territory: Territory;
}

/** Территории, лежащие внутри новой границы (их стены стираются). */
export function territoriesInside(territories: Territory[], border: Coord[]): Territory[] {
  return territories.filter((territory) => polygonInside(border, territory.border));
}

/**
 * Применяет захват: новая территория добавляется, все вложенные стены стираются,
 * точки внутри новой территории перекрашиваются в цвет захватчика.
 */
export function applyCapture(
  state: GameState,
  border: Coord[],
  color: Color,
  id: number,
): CaptureResult {
  const swallowed = territoriesInside(state.territories, border);
  const swallowedIds = new Set(swallowed.map((territory) => territory.id));

  let grid = state.grid;
  let converted = 0;
  grid = grid.map((row, y) =>
    row.map((cell, x) => {
      const p: Coord = { x, y };
      if (cell !== null && cell !== color && isStrictlyInside(p, border)) {
        converted += 1;
        return color;
      }
      return cell;
    }),
  );

  const territory: Territory = { id, color, border: border.map((p) => ({ x: p.x, y: p.y })) };
  const territories = [...state.territories.filter((t) => !swallowedIds.has(t.id)), territory];

  return { grid, territories, erased: swallowed.length, converted, territory };
}

/**
 * Стоимость клетки с кладом (часть 5 задания): захват клетки целиком считается
 * за 5 обычных клеток, захват половины (диагональ делит клетку пополам) — за 2.
 */
export const TREASURE_FULL_VALUE = 5;
export const TREASURE_HALF_VALUE = 2;

/** Допуск сравнения площадей: на решётке они кратны 0,5. */
const AREA_EPS = 1e-9;

/**
 * Во сколько обычных клеток оценивается клетка с кладом: 5 — клетка внутри
 * территории целиком, 2 — территория накрыла ровно её половину, 0 — клад вне
 * территории (в том числе когда граница лишь касается угла клетки).
 */
export function treasureCellValue(border: Coord[], cell: Coord): number {
  const covered = polygonAreaInCell(border, cell);
  if (covered >= 1 - AREA_EPS) return TREASURE_FULL_VALUE;
  if (covered >= 0.5 - AREA_EPS) return TREASURE_HALF_VALUE;
  return 0;
}

/**
 * Площадь территории с учётом кладов: обычная площадь плюс надбавки за
 * захваченные клетки с кладом (5 вместо 1 и 2 вместо 0,5).
 */
export function territoryScore(border: Coord[], treasures: Coord[] = []): number {
  const bonus = treasures.reduce((sum, cell) => {
    const value = treasureCellValue(border, cell);
    if (value === TREASURE_FULL_VALUE) return sum + (TREASURE_FULL_VALUE - 1);
    if (value === TREASURE_HALF_VALUE) return sum + (TREASURE_HALF_VALUE - 0.5);
    return sum;
  }, 0);
  return polygonArea(border) + bonus;
}

/** Суммарная площадь территорий каждого цвета (с учётом кладов). */
export function scoreTerritories(territories: Territory[], treasures: Coord[] = []): Record<Color, number> {
  const score: Record<Color, number> = { R: 0, B: 0 };
  for (const territory of territories) {
    score[territory.color] += territoryScore(territory.border, treasures);
  }
  return score;
}

/** Итог партии: победитель по площади с учётом кладов. */
export function determineOutcome(state: GameState): Outcome {
  const score = scoreTerritories(state.territories, state.treasures);
  const winner: Color | "draw" = score.R === score.B ? "draw" : score.R > score.B ? "R" : "B";
  return { winner, score };
}