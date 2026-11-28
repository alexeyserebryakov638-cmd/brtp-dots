/**
 * Локальный сервер партии: хранит игры в localStorage и синхронизирует вкладки
 * через BroadcastChannel. Позволяет демонстрировать часть 3 (игра за разными
 * компьютерами) без бэкенда: вкладки одного браузера играют роли разных клиентов,
 * а при наличии бэкенда используется HttpGameServer.
 *
 * Игрок опознаётся по идентификатору клиента, а не по имени; имена внутри
 * партии уникальны, поэтому двух игроков с одинаковым именем быть не может.
 */
import type { GameState, Turn } from "../engine";
import {
  cancelTurn,
  clickCell,
  createGame,
  emptyTurn,
  finishGame,
  offerFinish,
  passTurn,
  respondToFinish,
} from "../engine";
import type { GameAction, GameServer, GameSession, GameSummary, Player, Seat } from "./types";
import { DEFAULT_TURN_MS, isNameTaken, normalizeTreasureCount, normalizeTurnMs } from "./types";

const STORAGE_KEY = "kakaton.games.v3";
const CHANNEL_NAME = "kakaton.sync";
/** Сколько ждём вернувшегося игрока, прежде чем завершить партию. */
const DISCONNECT_MS = 30000;
/** Сколько длится ход по умолчанию: не уложился — ход переходит сопернику. */
const TURN_MS = DEFAULT_TURN_MS;
/** Сколько после этого партия ещё «помнит» своё состояние — можно вернуться. */
const RESUME_MS = 5 * 60 * 1000;

type Store = Record<string, GameSession>;

function readStore(): Store {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Store) : {};
  } catch {
    return {};
  }
}

function writeStore(store: Store): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Приватный режим браузера: состояние остаётся только в памяти вкладки.
  }
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 8);
}

function randomColor(): Seat["color"] {
  return Math.random() < 0.5 ? "R" : "B";
}

function seatOf(session: GameSession, playerId: string): Seat | undefined {
  return session.seats.find((seat) => seat.id === playerId);
}

function summary(session: GameSession): GameSummary {
  return {
    id: session.id,
    size: session.size,
    status: session.status,
    createdAt: session.createdAt,
    firstPlayer: session.firstPlayer,
    seats: session.seats,
    turnMs: session.turnMs,
    treasureCount: session.state.treasures.length,
    finishedAt: session.finishedAt,
  };
}

/** Отметка о том, что игрок на связи. */
function touch(session: GameSession, playerId: string): GameSession {
  if (!session.lastSeen || !session.disconnectMs) return session;
  return { ...session, lastSeen: { ...session.lastSeen, [playerId]: Date.now() } };
}

/**
 * Наблюдение за вышедшими: партия ожидания удаляется, начатая завершается.
 * В локальном режиме «выход» виден по тому, что вкладка перестала опрашивать
 * сервер (раз в секунду это делает useOnlineGame). Отсчёт идёт по самому
 * молчаливому участнику: опрос оставшегося игрока не должен поддерживать
 * жизнь партии.
 */
function sweep(store: Store): boolean {
  let changed = false;
  const now = Date.now();

  for (const session of Object.values(store)) {
    if (session.status === "finished") continue;
    const seen = session.lastSeen ?? {};
    const last = Math.min(...session.seats.map((seat) => seen[seat.id] ?? session.createdAt));
    if (now - last < DISCONNECT_MS) continue;

    if (session.status === "waiting") {
      delete store[session.id];
      changed = true;
      continue;
    }
    const finished = finishGame(session.state);
    store[session.id] = {
      ...session,
      state: finished.state,
      turn: finished.turn,
      status: "finished",
      endReason: "disconnect",
      finishedAt: now,
      // Сохраняем партию до выхода: вернувшийся игрок продолжит с этого места.
      resume: { state: session.state, turn: session.turn, at: now },
    };
    changed = true;
  }

  return changed;
}

/**
 * Истечение времени на ход: ход переходит сопернику без постановки точки.
 *
 * Отсчёт идёт от начала хода, промежуточные клики его не продлевают. Проверяется
 * при каждом чтении партии, поэтому смена хода видна сопернику сразу.
 */
function expireTurn(session: GameSession, now = Date.now()): GameSession {
  if (session.status !== "playing" || session.state.finished) return session;
  const started = session.turnStartedAt ?? session.createdAt;
  const limit = session.turnMs ?? TURN_MS;
  if (now - started < limit) return session;

  const passed = passTurn(session.state, session.turn);
  return {
    ...session,
    state: passed.state,
    turn: passed.turn,
    status: passed.state.finished ? "finished" : "playing",
    turnStartedAt: now,
    finishedAt: passed.state.finished ? now : session.finishedAt,
    notice:
      passed.event.type === "turn-timeout"
        ? `Время на ход вышло — ход переходит игроку «${passed.event.next === "R" ? "красный" : "чёрный"}».`
        : "Время на ход вышло.",
  };
}

/** Начало нового хода: таймер отсчитывается заново. */
function withNewTurn(session: GameSession, turnChanged: boolean, now = Date.now()): GameSession {
  if (!turnChanged) return session;
  return { ...session, turnStartedAt: now, notice: undefined };
}

/**
 * Вернулся ли игрок, чьё молчание завершило партию.
 *
 * Проверяется до отметки «на связи»: иначе опрос оставшегося участника
 * немедленно возвращал бы партию в игру и она никогда бы не завершилась.
 */
function isReturning(session: GameSession, playerId: string): boolean {
  if (!session.resume || !seatOf(session, playerId)) return false;
  const last = session.lastSeen?.[playerId] ?? session.createdAt;
  return Date.now() - last >= DISCONNECT_MS;
}

/**
 * Возврат в партию, завершённую из-за выхода игрока.
 *
 * Обновление страницы или закрытая на минуту вкладка не должны лишать игрока
 * его партии: пока не истёк срок возврата, состояние восстанавливается.
 */
function resumeIfPossible(session: GameSession, playerId: string): GameSession {
  if (session.status !== "finished" || session.endReason !== "disconnect") return session;
  const resume = session.resume;
  if (!resume || Date.now() - resume.at > RESUME_MS) return session;
  if (!seatOf(session, playerId)) return session;

  const { resume: _ignored, ...rest } = session;
  return {
    ...rest,
    endReason: undefined,
    finishedAt: undefined,
    notice: undefined,
    state: resume.state,
    turn: resume.turn,
    status: "playing",
    // Время на ход отсчитывается заново: иначе вернувшийся сразу терял бы ход.
    turnStartedAt: Date.now(),
  };
}

export class LocalGameServer implements GameServer {
  private channel: BroadcastChannel | null = null;

  constructor() {
    if (typeof BroadcastChannel !== "undefined") {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
    }
  }

  private commit(session: GameSession): GameSession {
    const store = readStore();
    store[session.id] = session;
    writeStore(store);
    this.channel?.postMessage(session.id);
    return session;
  }

  private load(id: string): GameSession {
    const session = readStore()[id];
    if (!session) throw new Error("Игра не найдена — обновите список игр");
    return session;
  }

  async listGames(): Promise<GameSummary[]> {
    const store = readStore();
    if (sweep(store)) writeStore(store);
    return Object.values(store)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(summary);
  }

  async createGame(size: number, player: Player, turnMs?: number, treasureCount?: number): Promise<GameSession> {
    const firstPlayer = randomColor();
    const state: GameState = createGame(size, firstPlayer, normalizeTreasureCount(treasureCount));
    return this.commit({
      id: randomId(),
      size: state.size,
      status: "waiting",
      firstPlayer,
      seats: [{ id: player.id, name: player.name, color: firstPlayer }],
      state,
      turn: emptyTurn(),
      createdAt: Date.now(),
      lastSeen: { [player.id]: Date.now() },
      disconnectMs: DISCONNECT_MS,
      turnStartedAt: Date.now(),
      turnMs: normalizeTurnMs(turnMs),
    });
  }

  async joinGame(id: string, player: Player): Promise<GameSession> {
    const session = this.load(id);
    // Имена в одной партии уникальны: иначе непонятно, кто именно ходит.
    // Проверка идёт до поиска по id: если идентификаторы случайно совпали
    // (например, играют в одном браузере), чужое имя всё равно не займёшь.
    if (isNameTaken(session.seats, player.name, player.id)) throw new Error("name-taken");

    const existing = seatOf(session, player.id);
    if (existing) {
      return isReturning(session, player.id) ? resumeIfPossible(session, player.id) : session;
    }
    if (session.status !== "waiting") throw new Error("К этой игре уже нельзя присоединиться");

    const second: Seat["color"] = session.firstPlayer === "R" ? "B" : "R";
    const seats: Seat[] = [
      ...session.seats,
      { id: player.id, name: player.name.trim(), color: second },
    ];
    // Партия началась — первый ход получает полный TURN_MS, а не остаток ожидания.
    return this.commit(touch({ ...session, seats, status: "playing", turnStartedAt: Date.now() }, player.id));
  }

  async getGame(id: string, playerId?: string): Promise<GameSession> {
    const store = readStore();
    // «Вернулся» определяем до отметки «на связи» — по прошлому молчанию.
    const before = store[id];
    const returning = Boolean(playerId && before && isReturning(before, playerId));
    // Завершение по выходу проверяется на каждом опросе, а не по таймеру:
    // так итог появляется у оставшегося игрока сразу после истечения срока.
    if (sweep(store)) writeStore(store);
    const session = store[id];
    if (!session) throw new Error("Игра не найдена — обновите список игр");
    // Опрос партии означает, что игрок на связи; заодно проверяем таймер хода.
    const current = expireTurn(returning && playerId ? resumeIfPossible(session, playerId) : session);
    return playerId ? this.commit(touch(current, playerId)) : current;
  }

  /**
   * Выход из партии. Пока ждём второго игрока, партия не имеет смысла и
   * удаляется; уже начатую партию оставить нельзя — она остаётся в списке.
   */
  async leaveGame(id: string, playerId: string): Promise<void> {
    const store = readStore();
    const session = store[id];
    if (!session) return;
    if (session.status !== "waiting") throw new Error("Партия уже идёт — выход невозможен");
    if (!seatOf(session, playerId)) return;

    delete store[id];
    writeStore(store);
    this.channel?.postMessage(id);
  }

  async act(id: string, playerId: string, action: GameAction): Promise<GameSession> {
    const session = this.load(id);
    const seat = seatOf(session, playerId);
    if (!seat) throw new Error("Вы не участник этой игры");
    if (session.status === "waiting") throw new Error("Ожидаем второго игрока");
    if (session.state.finished) throw new Error("Партия уже завершена");

    // Сначала проверяем таймер: опоздавший клик уже не попадает в свой ход.
    const expired = expireTurn(session);
    if (expired.state.finished) throw new Error("Партия уже завершена");

    const previous = { current: expired.state.current, bonus: expired.turn.bonus };
    let state = expired.state;
    let turn: Turn = expired.turn;

    switch (action.type) {
      case "click":
        if (state.current !== seat.color) throw new Error("Сейчас ход соперника");
        ({ state, turn } = clickCell(state, turn, action.at));
        break;
      case "cancel":
        if (state.current !== seat.color) throw new Error("Сейчас ход соперника");
        ({ state, turn } = cancelTurn(state, turn));
        break;
      case "offer-finish":
        // Предлагает тот, кто нажал кнопку, а не тот, чей сейчас ход.
        state = offerFinish(state, seat.color);
        break;
      case "respond-finish":
        if (!state.finishOffer) throw new Error("Никто не предлагал закончить игру");
        if (state.finishOffer === seat.color) throw new Error("На предложение отвечает соперник");
        ({ state } = respondToFinish(state, action.accept));
        turn = emptyTurn();
        break;
      default:
        throw new Error("Неизвестное действие");
    }

    const status = state.finished ? "finished" : "playing";
    // Таймер хода сбрасывается только когда ход действительно сменился (или партия
    // окончена): клики внутри своего хода его не продлевают.
    const turnChanged = state.finished || state.current !== previous.current || turn.bonus !== previous.bonus;
    const next = withNewTurn(
      { ...expired, state, turn, status, finishedAt: state.finished ? Date.now() : expired.finishedAt },
      turnChanged,
    );
    return this.commit(touch(next, playerId));
  }

  /** Очистка списка игр (используется в тестах и при демонстрации). */
  static reset(): void {
    writeStore({});
  }
}