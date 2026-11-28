/**
 * Базовые типы игрового движка.
 *
 * Движок (engine/) не зависит от React и от браузерных API — это позволяет
 * использовать его и в web-приложении, и в консольном решении (см. tools/build_console.mjs).
 */

/** Цвет игрока: R — красный, B — чёрный. */
export type Color = "R" | "B";

/** Точка на пересечении клеток. Координаты 0..size, (0,0) — левый верхний угол. */
export interface Coord {
  x: number;
  y: number;
}

/** Содержимое пересечения: null — точка не поставлена. */
export type Cell = Color | null;

/**
 * Захваченная территория.
 * border — координаты точек границы в порядке обхода (замкнутый многоугольник,
 * первая и последняя точки не повторяются).
 */
export interface Territory {
  id: number;
  color: Color;
  border: Coord[];
}

/** Полное состояние партии. */
export interface GameState {
  /** Размер поля: size x size клеток, точек (size+1) x (size+1). */
  size: number;
  /** Доска точек, индексация [y][x]. */
  grid: Cell[][];
  /**
   * Клетки с кладом (часть 5 задания): x и y — левая верхняя клетка.
   * Клад целиком даёт 5 клеток площади, половина клетки — 2.
   */
  treasures: Coord[];
  territories: Territory[];
  /** Игрок, чей сейчас ход. */
  current: Color;
  /** Сколько точек поставлено за партию. */
  moves: number;
  /** Партия завершена. */
  finished: boolean;
  /** Итог партии, заполняется при завершении. */
  outcome: Outcome | null;
  /** Цвет игрока, предложившего закончить игру досрочно (нужно согласие второго). */
  finishOffer: Color | null;
}

/** Итог партии. */
export interface Outcome {
  winner: Color | "draw";
  score: Record<Color, number>;
}

/** Фаза текущего хода. */
export type TurnPhase =
  /** Ожидание клика: можно поставить точку или начать стену от своей точки. */
  | "idle"
  /** Точка уже поставлена: клик по ней завершает ход. */
  | "placed"
  /** Строится стена. */
  | "wall";

/** Незавершённые действия текущего хода. */
export interface Turn {
  phase: TurnPhase;
  /** Точка, поставленная в этом ходу. */
  placed: Coord | null;
  /** Текущая цепочка точек строящейся стены. */
  wall: Coord[];
  /**
   * Ход является дополнительным (получен за захват территории).
   * Второй захват подряд дополнительного хода не даёт: ход переходит сопернику.
   */
  bonus: boolean;
}

/** Результат клика по доске. */
export interface ClickResult {
  state: GameState;
  turn: Turn;
  event: GameEvent;
}

/** События, которые движок сообщает интерфейсу. */
export type GameEvent =
  | { type: "point-placed"; at: Coord }
  | { type: "turn-switched"; next: Color }
  | { type: "wall-started"; at: Coord }
  | { type: "wall-extended"; at: Coord; length: number }
  | { type: "wall-removed"; at: Coord; length: number }
  | {
      type: "territory-captured";
      territory: Territory;
      captured: number;
      /** Был ли предоставлен дополнительный ход за этот захват. */
      bonus: boolean;
    }
  | { type: "turn-canceled" }
  | { type: "turn-timeout"; next: Color }
  | { type: "game-finished"; outcome: Outcome }
  | { type: "ignored"; reason: IgnoreReason };

/** Причина, по которой клик не повлиял на партию. */
export type IgnoreReason =
  | "game-finished"
  | "cell-outside"
  | "cell-occupied"
  | "opponent-point"
  | "not-adjacent"
  | "point-repeated"
  | "inside-territory"
  | "wall-too-short";

/** Коды ошибок проверки границы (часть 1 задания). Выводятся в этом порядке. */
export type BorderError =
  | "Not neighbors"
  | "No point"
  | "Different colors"
  | "Self-intersection"
  | "Duplicate"
  | "Inside";

/** Результат проверки предлагаемой границы. */
export type BorderCheck =
  | { ok: true; /** Номера захваченных территорий (с 1, в порядке входных данных). */ inside: number[] }
  | { ok: false; error: BorderError };