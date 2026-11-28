/**
 * Публичный API игрового движка.
 * Движок не зависит от React и браузера, поэтому используется и в web-UI,
 * и в консольном решении (tools/build_console.mjs собирает console/solution.js).
 */
export type {
  BorderCheck,
  BorderError,
  Cell,
  ClickResult,
  Color,
  Coord,
  GameEvent,
  GameState,
  IgnoreReason,
  Outcome,
  Territory,
  Turn,
  TurnPhase,
} from "./types";

export {
  MAX_SIZE,
  MAX_TREASURES,
  MIN_SIZE,
  cancelTurn,
  clickCell,
  createGame,
  emptyTurn,
  finishGame,
  offerFinish,
  otherColor,
  passTurn,
  placeTreasures,
  respondToFinish,
} from "./game";

export {
  TREASURE_FULL_VALUE,
  TREASURE_HALF_VALUE,
  applyCapture,
  determineOutcome,
  scoreTerritories,
  territoriesInside,
  territoryScore,
  treasureCellValue,
} from "./capture";

export { validateBorder } from "./border";

export {
  countPoints,
  createGrid,
  freeCells,
  hasFreeCell,
  isFree,
  isInsideBoard,
  pointsOfColor,
  territoryAt,
} from "./board";

export {
  borderPartlyInside,
  hasSelfIntersection,
  isNeighbor,
  isOnBoundary,
  isStrictlyInside,
  polygonArea,
  polygonAreaInCell,
  sameBorder,
  sameCoord,
} from "./geometry";