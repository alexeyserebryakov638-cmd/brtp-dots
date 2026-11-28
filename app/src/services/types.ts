/**
 * Контракт игрового сервера (часть 3 задания: игра через Интернет/локальную сеть).
 * Движок одинаков для всех реализаций, различается только транспорт.
 */
import type { Color, Coord, GameState, Turn } from "../engine";

export type GameStatus = "waiting" | "playing" | "finished";

/**
 * Игрок клиента. Идентификатор уникален для вкладки/устройства и служит
 * для определения своего цвета, поэтому совпадение имён не ломает партию.
 */
export interface Player {
  id: string;
  name: string;
}

/** Место за столом: игрок и его цвет. */
export interface Seat {
  id: string;
  name: string;
  color: Color;
}

/**
 * Имя занято, если в партии уже есть игрок с таким именем (без учёта регистра
 * и пробелов по краям). Своего места это не касается — проверка нужна при
 * входе в чужую партию.
 */
export function isNameTaken(seats: Seat[], name: string, exceptPlayerId?: string): boolean {
  const normalized = name.trim().toLowerCase();
  return seats.some(
    (seat) => seat.id !== exceptPlayerId && seat.name.trim().toLowerCase() === normalized,
  );
}

/** Краткая карточка игры для списка ожидающих партий. */
export interface GameSummary {
  id: string;
  size: number;
  status: GameStatus;
  createdAt: number;
  firstPlayer: Color;
  seats: Seat[];
  /** Длительность хода, мс (для подписи в списке партий). */
  turnMs?: number;
  /** Сколько кладов размещено на поле (часть 5 задания). */
  treasureCount?: number;
  /** Время завершения партии, мс (для подписи в списке игр). */
  finishedAt?: number;
}

/** Границы выбора длительности хода при создании партии. */
export const MIN_TURN_MS = 5000;
export const MAX_TURN_MS = 60000;
export const DEFAULT_TURN_MS = 30000;

/** Сколько кладов можно разместить на поле. */
export const MIN_TREASURES = 0;
export const MAX_TREASURES = 10;
export const DEFAULT_TREASURES = 0;

/**
 * Приведение заданной длительности хода к допустимому виду: целое число
 * секунд в пределах [MIN_TURN_MS, MAX_TURN_MS]. Некорректное значение
 * заменяется значением по умолчанию.
 */
export function normalizeTurnMs(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TURN_MS;
  const seconds = Math.round(parsed / 1000);
  return Math.min(MAX_TURN_MS, Math.max(MIN_TURN_MS, seconds * 1000));
}

/** Приведение количества кладов к целому числу в пределах 0–10. */
export function normalizeTreasureCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TREASURES;
  return Math.min(MAX_TREASURES, Math.max(MIN_TREASURES, Math.floor(parsed)));
}

/** Состояние партии, которое хранит сервер. */
export interface GameSession {
  id: string;
  size: number;
  status: GameStatus;
  firstPlayer: Color;
  seats: Seat[];
  state: GameState;
  /** Незавершённые действия текущего хода (авторитетны на сервере). */
  turn: Turn;
  /** Время создания, мс. */
  createdAt: number;
  /** Время завершения партии, мс. */
  finishedAt?: number;
  /** Почему партия завершена: соперник вышел, согласие, нет свободных точек. */
  endReason?: "disconnect" | "agreement" | "board-full";
  /** Время последнего запроса от каждого игрока, мс (для отсчёта до завершения). */
  lastSeen?: Record<string, number>;
  /** Сколько ждём вернувшегося игрока, мс. */
  disconnectMs?: number;
  /**
   * Состояние партии на момент завершения из-за выхода игрока. Пока не истёк
   * срок возврата, вернувшийся игрок продолжает партию с этого места.
   */
  resume?: { state: GameState; turn: Turn; at: number };
  /** Время сервера в момент ответа, мс: по нему клиент выравнивает таймер. */
  serverNow?: number;
  /** Когда начался текущий ход и сколько на него отведено, мс. */
  turnStartedAt?: number;
  turnMs?: number;
  /** Разовое сообщение сервера для строки состояния (например, о тайм-ауте). */
  notice?: string;
}

/** Действия игрока над партией. */
export type GameAction =
  | { type: "click"; at: Coord }
  | { type: "cancel" }
  | { type: "offer-finish" }
  | { type: "respond-finish"; accept: boolean };

/** Реализация сервера. */
export interface GameServer {
  listGames(): Promise<GameSummary[]>;
  /**
   * `turnMs` — длительность хода (по умолчанию `DEFAULT_TURN_MS`),
   * `treasureCount` — сколько кладов спрятать на поле (по умолчанию 0).
   */
  createGame(size: number, player: Player, turnMs?: number, treasureCount?: number): Promise<GameSession>;
  joinGame(id: string, player: Player): Promise<GameSession>;
  /**
   * Состояние партии. `playerId` передаётся, чтобы сервер видел, что игрок
   * ещё в сети (по этому же признаку отслеживаются вышедшие).
   */
  getGame(id: string, playerId?: string): Promise<GameSession>;
  /**
   * Выход игрока из партии. Если партия ещё ожидала второго участника и в ней
   * оставался один игрок, она удаляется из списка.
   */
  leaveGame(id: string, playerId: string): Promise<void>;
  act(id: string, playerId: string, action: GameAction): Promise<GameSession>;
}

/** Ключи, под которыми хранятся имя и идентификатор игрока. */
export const PLAYER_NAME_KEY = "kakaton.playerName";
export const PLAYER_ID_KEY = "kakaton.playerId";

/** Уникальный идентификатор клиента: живёт в рамках вкладки. */
export function createPlayerId(): string {
  return `p${Math.random().toString(36).slice(2, 10)}`;
}