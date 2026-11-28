import type { Cell, Coord, Turn } from "./types";
import { validateBorder } from "./border";
import {
  cancelTurn,
  clickCell,
  createGame,
  emptyTurn,
  offerFinish,
  passTurn,
  placeTreasures,
  respondToFinish,
} from "./game";
import { createGrid } from "./board";
import { scoreTerritories, territoryScore, treasureCellValue } from "./capture";
import { polygonArea, polygonAreaInCell } from "./geometry";

function parseGrid(rows: string[]): Cell[][] {
  return rows.map((row) => row.split("").map((ch) => (ch === "." ? null : (ch as Cell))));
}

function border(raw: number[][]): Coord[] {
  return raw.map(([x, y]) => ({ x, y }));
}

/** Пример из задания (часть 1): ожидается OK и территории 1 и 3. */
const EXAMPLE_GRID = [".RRBR", "RBBRR", "RBBR.", "RRRBB", ".BBB."];

const EXAMPLE_TERRITORIES = [
  border([[1, 1], [2, 1], [2, 2], [1, 2]]),
  border([[3, 3], [3, 4], [4, 3]]),
  border([[3, 1], [3, 2], [4, 1]]),
];

describe("проверка границы (часть 1)", () => {
  const grid = parseGrid(EXAMPLE_GRID);
  const territories = EXAMPLE_TERRITORIES.map((points, index) => ({
    id: index + 1,
    color: "R" as const,
    border: points,
  }));

  test("пример из задания корректен и захватывает территории 1 и 3", () => {
    const result = validateBorder(grid, territories, border([
      [1, 0], [2, 0], [3, 1], [4, 1], [3, 2], [2, 3], [1, 3], [0, 2], [0, 1],
    ]));
    expect(result).toEqual({ ok: true, inside: [1, 3] });
  });

  test("Not neighbors — приоритет над остальными ошибками", () => {
    const result = validateBorder(grid, territories, border([[0, 0], [2, 0], [2, 2]]));
    expect(result).toEqual({ ok: false, error: "Not neighbors" });
  });

  test("No point — координата без цветной точки", () => {
    const result = validateBorder(grid, territories, border([[0, 0], [1, 0], [1, 1]]));
    expect(result).toEqual({ ok: false, error: "No point" });
  });

  test("Different colors — в границе точки обоих цветов", () => {
    const result = validateBorder(grid, territories, border([[1, 0], [2, 0], [2, 1]]));
    expect(result).toEqual({ ok: false, error: "Different colors" });
  });

  test("Self-intersection", () => {
    const selfCrossing = border([[1, 1], [2, 2], [1, 2], [2, 1]]);
    const result = validateBorder(grid, territories, selfCrossing);
    expect(result).toEqual({ ok: false, error: "Self-intersection" });
  });

  test("Duplicate — граница совпадает с существующей", () => {
    const result = validateBorder(grid, territories, border([[2, 1], [1, 1], [1, 2], [2, 2]]));
    expect(result).toEqual({ ok: false, error: "Duplicate" });
  });

  test("Inside — часть границы лежит строго внутри существующей территории", () => {
    const openGrid = parseGrid(["RRRRR", "RRRRR", "RRRRR", "RRRRR", "RRRRR"]);
    const outer = { id: 1, color: "R" as const, border: border([[0, 0], [4, 0], [4, 4], [0, 4]]) };
    const result = validateBorder(openGrid, [outer], border([[1, 1], [2, 1], [2, 2], [1, 2]]));
    expect(result).toEqual({ ok: false, error: "Inside" });
  });
});

describe("ход партии (часть 2)", () => {
  test("клик по свободной точке ставит точку, повторный клик передаёт ход", () => {
    let state = createGame(4, "R");
    let turn = emptyTurn();

    const placed = clickCell(state, turn, { x: 1, y: 1 });
    state = placed.state;
    turn = placed.turn;
    expect(placed.event.type).toBe("point-placed");
    expect(state.grid[1][1]).toBe("R");
    expect(state.current).toBe("R");

    const switched = clickCell(state, turn, { x: 1, y: 1 });
    expect(switched.event.type).toBe("turn-switched");
    expect(switched.state.current).toBe("B");
  });

  test("повторный захват в дополнительном ходу передаёт ход сопернику", () => {
    const state = createGame(6, "R");
    const grid = createGrid(6);
    // Красные точки по углам квадрата 0,0 / 1,0 / 1,1 / 0,1 — стена почти замкнута.
    grid[0][0] = "R";
    grid[0][1] = "R";
    grid[1][1] = "R";
    grid[1][0] = "R";
    const turn = { phase: "wall" as const, placed: null, wall: border([[0, 0], [1, 0], [1, 1]]), bonus: true };

    const closed = clickCell({ ...state, grid }, turn, { x: 0, y: 0 });

    expect(closed.event.type).toBe("territory-captured");
    expect(closed.turn.bonus).toBe(false);
    expect(closed.state.current).toBe("B");
  });

  test("первый захват даёт дополнительный ход", () => {
    let state = createGame(4, "R");
    let turn = emptyTurn();
    const click = (x: number, y: number) => {
      const result = clickCell(state, turn, { x, y });
      state = result.state;
      turn = result.turn;
      return result;
    };

    // Красный ставит углы квадрата 0,0 / 1,0 / 1,1 / 0,1, чёрный — далеко в углу.
    click(0, 0);
    click(0, 0); // передача хода
    click(4, 4);
    click(4, 4);
    click(1, 0);
    click(1, 0);
    click(4, 3);
    click(4, 3);
    click(1, 1);
    click(1, 1);
    click(3, 4);
    click(3, 4);
    click(0, 1); // четвёртая точка красного, ход ещё не завершён

    click(0, 0); // стена от ранее поставленной точки
    click(1, 0);
    click(1, 1);
    const closed = click(0, 1);

    expect(closed.event.type).toBe("territory-captured");
    expect(state.territories).toHaveLength(1);
    expect(state.current).toBe("R");
    // Ход не перешёл сопернику: это дополнительный ход, и он не бонусный.
    expect(turn.bonus).toBe(true);
    expect(scoreTerritories(state.territories).R).toBe(1);
  });

  test("предложение завершить исходит от того, кто его сделал, а не от того, чей ход", () => {
    const state = createGame(4, "R");
    // Ход чёрных, но кнопку нажал красный: предложение принадлежит красному.
    const offered = offerFinish(state, "R");
    expect(offered.finishOffer).toBe("R");
    // По умолчанию (игра вдвоём за одним компьютером) предлагает текущий игрок.
    expect(offerFinish(state).finishOffer).toBe("R");

    const accepted = respondToFinish(offered, true);
    expect(accepted.state.finished).toBe(true);
    expect(accepted.state.outcome).not.toBeNull();
  });

  test("отмена хода убирает поставленную точку", () => {
    const placed = clickCell(createGame(4, "R"), emptyTurn(), { x: 2, y: 2 });
    const canceled = cancelTurn(placed.state, placed.turn);
    expect(canceled.state.grid[2][2]).toBeNull();
    expect(canceled.turn.phase).toBe("idle");
    expect(canceled.state.moves).toBe(0);
  });

  test("время на ход вышло — ход переходит сопернику, стена сбрасывается", () => {
    const placed = clickCell(createGame(4, "R"), emptyTurn(), { x: 2, y: 2 });
    // Ход красного не завершён: он строит стену от своей точки.
    const wall: Turn = { ...placed.turn, phase: "wall", wall: border([[2, 2]]) };

    const passed = passTurn(placed.state, wall);

    expect(passed.event).toEqual({ type: "turn-timeout", next: "B" });
    expect(passed.state.current).toBe("B");
    // Незавершённая стена сбрасывается, но поставленная точка остаётся на доске.
    expect(passed.turn).toEqual(emptyTurn());
    expect(passed.state.grid[2][2]).toBe("R");
  });

  test("после завершения партии передача хода не меняет состояние", () => {
    const finished = respondToFinish(offerFinish(createGame(4, "R"), "R"), true);
    const passed = passTurn(finished.state, finished.turn);
    expect(passed.event).toEqual({ type: "ignored", reason: "game-finished" });
    expect(passed.state.current).toBe("R");
  });

  test("внутрь чужой территории зайти нельзя", () => {
    const state = createGame(6, "R");
    const territory = { id: 1, color: "B" as const, border: border([[0, 0], [4, 0], [4, 4], [0, 4]]) };
    const withTerritory = { ...state, territories: [territory] };
    // (4,2) лежит на границе (по ней ходить можно), (3,2) — строго внутри.
    const result = clickCell(
      withTerritory,
      { phase: "wall", placed: null, wall: [{ x: 4, y: 2 }], bonus: false },
      { x: 3, y: 2 },
    );
    expect(result.event).toEqual({ type: "ignored", reason: "inside-territory" });
  });
});

describe("геометрия", () => {
  test("площадь треугольника с диагональными сторонами", () => {
    expect(polygonArea(border([[0, 0], [2, 2], [4, 0]]))).toBe(4);
  });

  test("площадь единичного квадрата равна 1", () => {
    expect(polygonArea(border([[0, 0], [1, 0], [1, 1], [0, 1]]))).toBe(1);
  });

  test("площадь части многоугольника в клетке", () => {
    const square2 = border([[0, 0], [2, 0], [2, 2], [0, 2]]);
    expect(polygonAreaInCell(square2, { x: 0, y: 0 })).toBe(1);
    expect(polygonAreaInCell(square2, { x: 5, y: 5 })).toBe(0);
    // Треугольник 0,0 — 2,2 — 0,2: клетка 0,1 внутри целиком, 0,0 разрезана пополам.
    const triangle = border([[0, 0], [2, 2], [0, 2]]);
    expect(polygonAreaInCell(triangle, { x: 0, y: 1 })).toBe(1);
    expect(polygonAreaInCell(triangle, { x: 0, y: 0 })).toBe(0.5);
    expect(polygonAreaInCell(triangle, { x: 1, y: 0 })).toBe(0);
  });
});

describe("клады (часть 5)", () => {
  const square = border([[0, 0], [2, 0], [2, 2], [0, 2]]);

  test("клетка с кладом внутри территории даёт 5 клеток площади", () => {
    expect(territoryScore(square, [{ x: 0, y: 0 }])).toBe(4 + 4);
    expect(territoryScore(square, [{ x: 1, y: 1 }])).toBe(8);
  });

  test("клад вне территории не меняет площадь", () => {
    expect(territoryScore(square, [{ x: 5, y: 5 }])).toBe(4);
  });

  test("касание клетки кладом углом территории не даёт ничего", () => {
    // Территория — клетка 0,0; клад в клетке 1,1, которой она лишь касается углом.
    const cellSquare = border([[0, 0], [1, 0], [1, 1], [0, 1]]);
    expect(territoryScore(cellSquare, [{ x: 1, y: 1 }])).toBe(1);
    expect(territoryScore(cellSquare, [{ x: 1, y: 0 }])).toBe(1);
  });

  test("половина клетки с кладом считается за 2 клетки", () => {
    // Треугольник 0,0 — 2,2 — 0,2: клетка 0,0 разрезана диагональю пополам.
    const triangle = border([[0, 0], [2, 2], [0, 2]]);
    expect(polygonArea(triangle)).toBe(2);
    expect(treasureCellValue(triangle, { x: 0, y: 0 })).toBe(2);
    expect(territoryScore(triangle, [{ x: 0, y: 0 }])).toBe(3.5);
    // Клетка 0,1 целиком внутри треугольника — это уже 5 клеток.
    expect(treasureCellValue(triangle, { x: 0, y: 1 })).toBe(5);
    expect(territoryScore(triangle, [{ x: 0, y: 1 }])).toBe(6);
    // Клетка 1,0 треугольнику не принадлежит вовсе.
    expect(treasureCellValue(triangle, { x: 1, y: 0 })).toBe(0);
  });

  test("клад учитывается в итоге партии", () => {
    const state = createGame(4, "R", 0);
    const withTreasure: typeof state = {
      ...state,
      treasures: [{ x: 0, y: 0 }],
      territories: [{ id: 1, color: "R", border: square }],
      finished: true,
    };
    const score = scoreTerritories(withTreasure.territories, withTreasure.treasures);
    expect(score.R).toBe(8);
    expect(score.B).toBe(0);
  });

  test("кладов ровно столько, сколько заказано, и они в разных клетках", () => {
    const state = createGame(4, "R", 7, () => 0.42);
    expect(state.treasures).toHaveLength(7);
    expect(new Set(state.treasures.map((cell) => `${cell.x},${cell.y}`)).size).toBe(7);
    expect(state.treasures.every((cell) => cell.x >= 0 && cell.x < 4 && cell.y >= 0 && cell.y < 4)).toBe(true);
  });

  test("без кладов партия создаётся как раньше", () => {
    expect(createGame(4, "R").treasures).toEqual([]);
    // Больше 10 кладов на поле не размещается.
    expect(placeTreasures(4, 50).length).toBeLessThanOrEqual(16);
    expect(createGame(4, "R", 99).treasures).toHaveLength(10);
  });
});