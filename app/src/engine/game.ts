/**
 * Конечный автомат партии: клик по доске, отмена хода, досрочное завершение.
 *
 * Механика хода (по заданию):
 *  1. игрок кликает свободное пересечение — появляется его точка;
 *  2. клик по этой же точке передаёт ход сопернику;
 *  3. можно начать стену от поставленной точки, кликая по соседним своим точкам
 *     и вернувшись в исходную — тогда игрок получает дополнительный ход;
 *     но цепочка не бесконечна: захват в дополнительном ходу передаёт ход сопернику;
 *  4. стену можно строить и от ранее поставленной своей точки;
 *  5. незавершённый ход можно отменить и начать заново.
 */
import type { ClickResult, Color, Coord, GameEvent, GameState, Turn } from "./types";
import { createGrid, hasFreeCell, isInsideBoard, samePoint, territoryAt, withPoint } from "./board";
import { isNeighbor, sameCoord } from "./geometry";
import { validateBorder } from "./border";
import { applyCapture, determineOutcome } from "./capture";

export const MIN_SIZE = 4;
export const MAX_SIZE = 20;
/** Сколько кладов можно разместить на поле (часть 5 задания). */
export const MAX_TREASURES = 10;

export function otherColor(color: Color): Color {
  return color === "R" ? "B" : "R";
}

export function emptyTurn(): Turn {
  return { phase: "idle", placed: null, wall: [], bonus: false };
}

/**
 * Случайные клетки с кладом: count различных клеток поля size x size.
 * `random` передаётся параметром, чтобы тесты не зависели от Math.random.
 */
export function placeTreasures(size: number, count: number, random: () => number = Math.random): Coord[] {
  const cells: Coord[] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) cells.push({ x, y });
  }
  const total = Math.min(cells.length, Math.max(0, Math.floor(count)));
  for (let i = 0; i < total; i += 1) {
    const offset = Math.min(cells.length - i - 1, Math.max(0, Math.floor(random() * (cells.length - i))));
    const picked = cells[i + offset];
    cells[i + offset] = cells[i];
    cells[i] = picked;
  }
  return cells.slice(0, total).sort((a, b) => a.y - b.y || a.x - b.x);
}

export function createGame(
  size: number,
  first: Color = "R",
  treasureCount = 0,
  random: () => number = Math.random,
): GameState {
  const clamped = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(size)));
  const treasures = Math.min(MAX_TREASURES, Math.max(0, Math.floor(treasureCount)));
  return {
    size: clamped,
    grid: createGrid(clamped),
    treasures: placeTreasures(clamped, treasures, random),
    territories: [],
    current: first,
    moves: 0,
    finished: false,
    outcome: null,
    finishOffer: null,
  };
}

function nextTerritoryId(state: GameState): number {
  return state.territories.reduce((max, territory) => Math.max(max, territory.id), 0) + 1;
}

/** Завершает партию и фиксирует итог. */
export function finishGame(state: GameState): ClickResult {
  const finished: GameState = { ...state, finished: true, finishOffer: null };
  const outcome = determineOutcome(finished);
  return {
    state: { ...finished, outcome },
    turn: emptyTurn(),
    event: { type: "game-finished", outcome },
  };
}

/** Передаёт ход сопернику; если свободных пересечений нет — партия завершается. */
function switchTurn(state: GameState, turn: Turn): ClickResult {
  const next = otherColor(state.current);
  const switched: GameState = { ...state, current: next };
  if (!hasFreeCell(switched)) return finishGame(switched);
  return { state: switched, turn: emptyTurn(), event: { type: "turn-switched", next } };
}

/** Клик по пересечению доски. Возвращает новое состояние и событие для интерфейса. */
export function clickCell(state: GameState, turn: Turn, at: Coord): ClickResult {
  if (state.finished) return { state, turn, event: { type: "ignored", reason: "game-finished" } };
  if (!isInsideBoard(state.size, at)) return { state, turn, event: { type: "ignored", reason: "cell-outside" } };

  const color = state.current;
  const own = state.grid[at.y][at.x] === color;
  const free = state.grid[at.y][at.x] === null;

  if (turn.phase === "idle") {
    if (free) {
      const placed: GameState = {
        ...state,
        grid: withPoint(state.grid, at, color),
        moves: state.moves + 1,
      };
      return {
        state: placed,
        turn: { phase: "placed", placed: at, wall: [], bonus: turn.bonus },
        event: { type: "point-placed", at },
      };
    }
    if (own) {
      return {
        state,
        turn: { phase: "wall", placed: null, wall: [at], bonus: turn.bonus },
        event: { type: "wall-started", at },
      };
    }
    return { state, turn, event: { type: "ignored", reason: "cell-occupied" } };
  }

  if (turn.phase === "placed") {
    if (samePoint(at, turn.placed)) return switchTurn(state, turn);
    if (own) {
      const wall = turn.placed && isNeighbor(turn.placed, at) ? [turn.placed, at] : [at];
      return {
        state,
        turn: { phase: "wall", placed: turn.placed, wall, bonus: turn.bonus },
        event: { type: "wall-started", at },
      };
    }
    return { state, turn, event: { type: "ignored", reason: free ? "cell-occupied" : "opponent-point" } };
  }

  const wall = turn.wall;
  const last = wall[wall.length - 1];

  // Клик по последней точке стены снимает последний шаг.
  if (wall.length > 1 && sameCoord(at, last)) {
    return {
      state,
      turn: { ...turn, wall: wall.slice(0, -1) },
      event: { type: "wall-removed", at, length: wall.length - 1 },
    };
  }

  // Замыкание стены.
  if (sameCoord(at, wall[0])) {
    if (wall.length < 3) return { state, turn, event: { type: "ignored", reason: "wall-too-short" } };
    const check = validateBorder(state.grid, state.territories, wall);
    if (!check.ok) {
      const reason = check.error === "Inside" ? "inside-territory" : check.error === "Duplicate" ? "point-repeated" : "not-adjacent";
      return { state, turn, event: { type: "ignored", reason } };
    }
    const capture = applyCapture(state, wall, color, nextTerritoryId(state));
    const captured: GameState = { ...state, grid: capture.grid, territories: capture.territories };
    const event: GameEvent = {
      type: "territory-captured",
      territory: capture.territory,
      captured: capture.erased,
      bonus: !turn.bonus,
    };
    // Захват даёт внеочередной ход, но не цепочкой: если он случился в
    // дополнительном ходу, ход переходит сопернику.
    if (turn.bonus) return { ...switchTurn(captured, turn), event };
    return { state: captured, turn: { ...emptyTurn(), bonus: true }, event };
  }

  if (!isNeighbor(last, at)) return { state, turn, event: { type: "ignored", reason: "not-adjacent" } };
  if (wall.some((p) => sameCoord(p, at))) return { state, turn, event: { type: "ignored", reason: "point-repeated" } };
  if (territoryAt(state.territories, at)) return { state, turn, event: { type: "ignored", reason: "inside-territory" } };
  if (!own) return { state, turn, event: { type: "ignored", reason: free ? "cell-occupied" : "opponent-point" } };

  const extended = [...wall, at];
  return { state, turn: { ...turn, wall: extended }, event: { type: "wall-extended", at, length: extended.length } };
}

/**
 * Истечение времени на ход: ход переходит сопернику без постановки точки.
 * Незаконченная стена сбрасывается, дополнительный ход не сохраняется.
 */
export function passTurn(state: GameState, turn: Turn): ClickResult {
  if (state.finished) return { state, turn, event: { type: "ignored", reason: "game-finished" } };
  const passed = switchTurn(state, turn);
  if (passed.event.type === "turn-switched") {
    return { ...passed, event: { type: "turn-timeout", next: passed.event.next } };
  }
  return passed;
}

/** Отмена всех действий незавершённого хода. */
export function cancelTurn(state: GameState, turn: Turn): ClickResult {
  if (state.finished || turn.phase === "idle") {
    return { state, turn, event: { type: "ignored", reason: turn.phase === "idle" ? "game-finished" : "wall-too-short" } };
  }
  const restored: GameState = turn.placed
    ? { ...state, grid: withPoint(state.grid, turn.placed, null), moves: Math.max(0, state.moves - 1) }
    : state;
  return { state: restored, turn: emptyTurn(), event: { type: "turn-canceled" } };
}

/**
 * Предложение закончить игру досрочно.
 *
 * `offeredBy` — цвет предложившего. В сетевой партии ходит один игрок, а
 * предложить может и второй, поэтому цвет передаётся явно; для игры вдвоём за
 * одним компьютером по умолчанию берётся текущий игрок.
 */
export function offerFinish(state: GameState, offeredBy: Color = state.current): GameState {
  if (state.finished || state.finishOffer) return state;
  return { ...state, finishOffer: offeredBy };
}

/** Ответ на предложение: согласие завершает партию, отказ снимает предложение. */
export function respondToFinish(state: GameState, accept: boolean): ClickResult {
  if (state.finished || !state.finishOffer) return { state, turn: emptyTurn(), event: { type: "ignored", reason: "game-finished" } };
  if (accept) return finishGame(state);
  return { state: { ...state, finishOffer: null }, turn: emptyTurn(), event: { type: "turn-canceled" } };
}