/**
 * Сервер партии по HTTP (бэкенд хакатона).
 *
 * Ожидаемый контракт API:
 *   GET  /games                          -> GameSummary[]
 *   POST /games {size, player, turnMs, treasureCount} -> GameSession
 *   POST /games/:id/join {player}        -> GameSession
 *   GET  /games/:id                      -> GameSession
 *   POST /games/:id/leave {playerId}     -> 204 (партия ожидания удаляется)
 *   POST /games/:id/actions {playerId, action} -> GameSession
 */
import type { GameAction, GameServer, GameSession, GameSummary, Player } from "./types";

/**
 * Адрес API. По умолчанию — тот же хост, с которого открыт интерфейс:
 * сервер партии раздаёт и build/, и API, поэтому телефону и ноутбуку достаточно
 * одного адреса (например http://192.168.0.4:8080). Абсолютный URL нужен только
 * при раздельной разработке (CRA на 3000, сервер на 8080).
 */
export const API_BASE = (process.env.REACT_APP_API_URL ?? "/api").replace(/\/$/, "");

/** Сколько игроков сервер видит онлайн (для счётчика в шапке). */
export async function fetchOnline(playerId: string): Promise<number> {
  try {
    const response = await fetch(`${API_BASE}/online?playerId=${encodeURIComponent(playerId)}`);
    if (!response.ok) return 1;
    const data = (await response.json()) as { online?: number };
    return typeof data.online === "number" ? data.online : 1;
  } catch {
    return 1;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    // Сеть недоступна: чаще всего открыли интерфейс не с того адреса.
    throw new Error("Сервер партии недоступен — откройте игру по адресу сервера из его консоли");
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    // 409 от сервера означает конфликт: имя занято или партия уже началась.
    if (response.status === 409) throw new Error(text || "name-taken");
    throw new Error(text || `Ошибка запроса ${path}: ${response.status}`);
  }
  // 204 — успешный ответ без тела (выход из партии).
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export class HttpGameServer implements GameServer {
  async listGames(): Promise<GameSummary[]> {
    return request<GameSummary[]>("/games");
  }

  async createGame(size: number, player: Player, turnMs?: number, treasureCount?: number): Promise<GameSession> {
    return request<GameSession>("/games", {
      method: "POST",
      body: JSON.stringify({ size, player, turnMs, treasureCount }),
    });
  }

  async joinGame(id: string, player: Player): Promise<GameSession> {
    return request<GameSession>(`/games/${id}/join`, { method: "POST", body: JSON.stringify({ player }) });
  }

  async getGame(id: string, playerId?: string): Promise<GameSession> {
    const query = playerId ? `?playerId=${encodeURIComponent(playerId)}` : "";
    return request<GameSession>(`/games/${id}${query}`);
  }

  async leaveGame(id: string, playerId: string): Promise<void> {
    await request<void>(`/games/${id}/leave`, {
      method: "POST",
      body: JSON.stringify({ playerId }),
    });
  }

  async act(id: string, playerId: string, action: GameAction): Promise<GameSession> {
    return request<GameSession>(`/games/${id}/actions`, {
      method: "POST",
      body: JSON.stringify({ playerId, action }),
    });
  }
}