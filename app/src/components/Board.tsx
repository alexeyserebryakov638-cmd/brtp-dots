import React, { useMemo, useState } from "react";
import type { Color, Coord, GameState, Territory, Turn } from "../engine";
import { territoryScore } from "../engine";
import "./Board.css";

const CELL = 28;
const PAD = 22;

export const COLOR_HEX: Record<Color, string> = {
  R: "#d64541",
  B: "#16161a",
};

const COLOR_NAME: Record<Color, string> = {
  R: "красный",
  B: "чёрный",
};

interface BoardProps {
  state: GameState;
  turn: Turn;
  /** Доска принимает клики (ход игрока доступен). */
  interactive: boolean;
  onCellClick: (at: Coord) => void;
}

function center(border: Coord[]): Coord {
  const sum = border.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / border.length, y: sum.y / border.length };
}

function toSvg(p: Coord): { cx: number; cy: number } {
  return { cx: PAD + p.x * CELL, cy: PAD + p.y * CELL };
}

function polygonPoints(border: Coord[]): string {
  return border.map((p) => {
    const { cx, cy } = toSvg(p);
    return `${cx},${cy}`;
  }).join(" ");
}

const TerritoryShape: React.FC<{ territory: Territory; treasures: Coord[] }> = ({ territory, treasures }) => {
  const color = COLOR_HEX[territory.color];
  const label = toSvg(center(territory.border));
  return (
    <g>
      <polygon points={polygonPoints(territory.border)} fill={color} fillOpacity={0.1} />
      <polygon
        points={polygonPoints(territory.border)}
        fill="none"
        stroke={color}
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <text x={label.cx} y={label.cy} className="board-area" fill={color}>
        {territoryScore(territory.border, treasures)}
      </text>
    </g>
  );
};

/** Клад в клетке: золотая монета, видная поверх захваченной территории. */
const TreasureMark: React.FC<{ cell: Coord }> = ({ cell }) => {
  const { cx, cy } = toSvg({ x: cell.x + 0.5, y: cell.y + 0.5 });
  return (
    <g className="board-treasure">
      <title>{`Клад: клетка ${cell.x}, ${cell.y}`}</title>
      <circle cx={cx} cy={cy} r={CELL * 0.24} className="board-treasure-body" />
      <circle cx={cx} cy={cy} r={CELL * 0.1} className="board-treasure-core" />
    </g>
  );
};

/** SVG-доска: точки на пересечениях, стены, захваченные территории. */
const Board: React.FC<BoardProps> = ({ state, turn, interactive, onCellClick }) => {
  const [hover, setHover] = useState<Coord | null>(null);
  const size = state.size;
  const extent = size * CELL + PAD * 2;
  const current = state.current;

  const cells = useMemo(() => {
    const result: Coord[] = [];
    for (let y = 0; y <= size; y += 1) {
      for (let x = 0; x <= size; x += 1) result.push({ x, y });
    }
    return result;
  }, [size]);

  const wallPoints = turn.wall.map((p) => {
    const { cx, cy } = toSvg(p);
    return `${cx},${cy}`;
  }).join(" ");

  const hoverPoint = hover ? toSvg(hover) : null;
  const hoverFree = hover ? state.grid[hover.y][hover.x] === null : false;

  return (
    <svg
      className="board"
      viewBox={`0 0 ${extent} ${extent}`}
      width={extent}
      height={extent}
      role="img"
      aria-label={`Игровое поле ${size} на ${size} клеток`}
    >
      <rect x={0} y={0} width={extent} height={extent} className="board-background" />

      {state.territories.map((territory) => (
        <TerritoryShape key={territory.id} territory={territory} treasures={state.treasures} />
      ))}

      {Array.from({ length: size + 1 }, (_, i) => (
        <g key={`grid-${i}`} className="board-grid">
          <line x1={PAD} y1={PAD + i * CELL} x2={PAD + size * CELL} y2={PAD + i * CELL} />
          <line x1={PAD + i * CELL} y1={PAD} x2={PAD + i * CELL} y2={PAD + size * CELL} />
        </g>
      ))}

      {state.treasures.map((cell) => (
        <TreasureMark key={`treasure-${cell.x}-${cell.y}`} cell={cell} />
      ))}

      {turn.wall.length > 1 && (
        <polyline
          points={wallPoints}
          fill="none"
          stroke={COLOR_HEX[current]}
          strokeWidth={3}
          strokeDasharray="6 5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.8}
        />
      )}

      {cells.map((p) => {
        const cell = state.grid[p.y][p.x];
        if (!cell) return null;
        const { cx, cy } = toSvg(p);
        const isLast = turn.placed && turn.placed.x === p.x && turn.placed.y === p.y;
        return (
          <g key={`point-${p.x}-${p.y}`}>
            {isLast && (
              <circle
                cx={cx}
                cy={cy}
                r={CELL * 0.34}
                fill="none"
                stroke={COLOR_HEX[cell]}
                strokeWidth={1.5}
                opacity={0.35}
              />
            )}
            <circle cx={cx} cy={cy} r={CELL * 0.18} fill={COLOR_HEX[cell]} />
          </g>
        );
      })}

      {hoverPoint && interactive && (
        <circle
          cx={hoverPoint.cx}
          cy={hoverPoint.cy}
          r={CELL * 0.18}
          fill={hoverFree ? COLOR_HEX[current] : "none"}
          fillOpacity={0.3}
          stroke={COLOR_HEX[current]}
          strokeWidth={1.5}
          opacity={0.7}
        />
      )}

      {interactive &&
        cells.map((p) => {
          const { cx, cy } = toSvg(p);
          return (
            <rect
              key={`hit-${p.x}-${p.y}`}
              x={cx - CELL / 2}
              y={cy - CELL / 2}
              width={CELL}
              height={CELL}
              fill="transparent"
              className="board-hit"
              onMouseEnter={() => setHover(p)}
              onMouseLeave={() => setHover((prev) => (prev && prev.x === p.x && prev.y === p.y ? null : prev))}
              onClick={() => onCellClick(p)}
            >
              <title>{`${p.x}, ${p.y}`}</title>
            </rect>
          );
        })}
    </svg>
  );
};

export default Board;
export { COLOR_NAME };