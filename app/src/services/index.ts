/**
 * Выбор реализации сервера партии.
 * По умолчанию — локальный сервер (работает без бэкенда, вкладки синхронизируются
 * через BroadcastChannel). Чтобы подключить бэкенд, задайте REACT_APP_SERVER=http.
 */
import { HttpGameServer } from "./http";
import { LocalGameServer } from "./local";
import type { GameServer } from "./types";

let instance: GameServer | null = null;

export function getGameServer(): GameServer {
  if (!instance) {
    instance = process.env.REACT_APP_SERVER === "http" ? new HttpGameServer() : new LocalGameServer();
  }
  return instance;
}

export type { GameAction, GameServer, GameSession, GameStatus, GameSummary, Player, Seat } from "./types";
export {
  createPlayerId,
  DEFAULT_TREASURES,
  DEFAULT_TURN_MS,
  isNameTaken,
  MAX_TREASURES,
  MAX_TURN_MS,
  MIN_TREASURES,
  MIN_TURN_MS,
  normalizeTreasureCount,
  normalizeTurnMs,
  PLAYER_ID_KEY,
  PLAYER_NAME_KEY,
} from "./types";
export { API_BASE, fetchOnline } from "./http";
