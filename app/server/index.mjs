/**
 * Сервер партии для игры по локальной сети (часть 3 задания).
 *
 * Без внешних зависимостей: только node:http, поэтому работает даже там, где
 * npm-пакеты недоступны. Логика партии — тот же движок из src/engine,
 * собранный в server/engine.bundle.mjs (tools/build_server_engine.mjs).
 *
 * Запуск:  npm run server   (или node server/index.mjs)
 * Отдаёт:  собранный build/ на http://<IP-адреса>:8080 и REST API под /api.
 * Список адресов для второго компьютера печатается в консоль при старте.
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import * as engine from "./engine.bundle.mjs";

const PORT = Number(process.env.PORT ?? 8080);
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BUILD = join(ROOT, "build");
/** Сколько клиент считается онлайн без новых запросов. */
const ONLINE_TTL_MS = 15000;
/** Сколько ждём вернувшегося игрока, прежде чем завершить партию. */
const DISCONNECT_MS = Number(process.env.DISCONNECT_MS ?? 30000);
/** Сколько длится один ход по умолчанию: не уложился — ход переходит сопернику. */
const TURN_MS = Number(process.env.TURN_MS ?? 30000);
/** Границы выбора длительности хода при создании партии. */
const MIN_TURN_MS = 5000;
const MAX_TURN_MS = 60000;
/** Сколько кладов можно спрятать на поле. */
const MAX_TREASURES = 10;
/** Сколько после этого партия «помнит» своё состояние — можно вернуться. */
const RESUME_MS = Number(process.env.RESUME_MS ?? 5 * 60 * 1000);
/** Как часто проверяем, не вышел ли кто-то из партии. */
const SWEEP_MS = 5000;
const MAX_BODY_BYTES = 64 * 1024;

/** id партии -> партия. */
const games = new Map();
/** playerId -> последний запрос, для счётчика онлайна и отслеживания выходов. */
const seen = new Map();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
};

function randomId(length = 6) {
  return Math.random().toString(36).slice(2, 2 + length);
}

function randomColor() {
  return Math.random() < 0.5 ? "R" : "B";
}

function seatOf(session, playerId) {
  return session.seats.find((seat) => seat.id === playerId);
}

function summary(session) {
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

/** Сколько кладов спрятать: целое число в пределах 0–10. */
function treasureCountFrom(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(MAX_TREASURES, Math.max(0, Math.floor(parsed)));
}

/**
 * Длительность хода из запроса: целое число секунд в пределах 5–60.
 * Некорректное значение заменяется значением по умолчанию.
 */
function turnMsFrom(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return TURN_MS;
  const seconds = Math.round(parsed / 1000);
  return Math.min(MAX_TURN_MS, Math.max(MIN_TURN_MS, seconds * 1000));
}

/** Ошибка с HTTP-статусом: 409 — конфликт (имя занято, партия началась). */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, "Слишком большой запрос"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("error", reject);
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, "Некорректный JSON"));
      }
    });
  });
}

function playerFrom(value, fallbackId) {
  const id = typeof value?.id === "string" && value.id ? value.id : fallbackId;
  const name = typeof value?.name === "string" && value.name.trim() ? value.name.trim() : "Игрок";
  if (!id) throw new HttpError(400, "Не передан player");
  return { id: id.slice(0, 64), name: name.slice(0, 24) };
}

function touch(playerId) {
  if (playerId) seen.set(playerId, Date.now());
}

/** Отмечает игрока как находящегося на связи (для таймера до завершения). */
function touchSeat(session, playerId) {
  touch(playerId);
  if (!playerId || !session.lastSeen) return;
  session.lastSeen[playerId] = Date.now();
}

/**
 * Вернулся ли игрок, чьё молчание завершило партию.
 *
 * Проверяется до отметки «на связи»: иначе опрос оставшегося участника
 * немедленно возвращал бы партию в игру и она никогда бы не завершилась.
 */
function isReturning(session, playerId) {
  if (!session.resume || !seatOf(session, playerId)) return false;
  const last = session.lastSeen?.[playerId] ?? session.createdAt;
  return Date.now() - last >= DISCONNECT_MS;
}

/**
 * Возврат в партию, завершённую из-за выхода игрока.
 *
 * Обновление страницы, перезагрузка или закрытая на минуту вкладка не должны
 * лишать игрока партии: пока не истёк срок возврата, состояние восстанавливается.
 */
function resumeIfPossible(session, playerId) {
  if (session.status !== "finished" || session.endReason !== "disconnect") return session;
  const resume = session.resume;
  if (!resume || Date.now() - resume.at > RESUME_MS) return session;
  if (!seatOf(session, playerId)) return session;

  delete session.resume;
  delete session.endReason;
  delete session.finishedAt;
  session.state = resume.state;
  session.turn = resume.turn;
  session.status = "playing";
  // Время на ход отсчитывается заново: иначе вернувшийся сразу терял бы ход.
  session.turnStartedAt = Date.now();
  delete session.notice;
  return session;
}

/* --- Действия, повторяющие LocalGameServer --- */

function createGame(size, player, turnMs, treasureCount) {
  const checked = Number(size);
  if (!Number.isInteger(checked) || checked < engine.MIN_SIZE || checked > engine.MAX_SIZE) {
    throw new HttpError(400, `Размер поля от ${engine.MIN_SIZE} до ${engine.MAX_SIZE}`);
  }
  const firstPlayer = randomColor();
  const state = engine.createGame(checked, firstPlayer, treasureCountFrom(treasureCount));
  const session = {
    id: randomId(),
    size: state.size,
    status: "waiting",
    firstPlayer,
    seats: [{ id: player.id, name: player.name, color: firstPlayer }],
    state,
    turn: engine.emptyTurn(),
    createdAt: Date.now(),
    lastSeen: { [player.id]: Date.now() },
    disconnectMs: DISCONNECT_MS,
    turnStartedAt: Date.now(),
    turnMs: turnMsFrom(turnMs),
  };
  games.set(session.id, session);
  return session;
}

function joinGame(id, player) {
  const session = games.get(id);
  if (!session) throw new HttpError(404, "Игра не найдена — обновите список игр");
  // Имена в одной партии уникальны. Проверка до поиска по id: при совпадении
  // идентификаторов (игра в одном браузере) чужое имя всё равно не занять.
  const clash = session.seats.some(
    (seat) => seat.id !== player.id && seat.name.trim().toLowerCase() === player.name.trim().toLowerCase(),
  );
  if (clash) throw new HttpError(409, "name-taken");

  if (seatOf(session, player.id)) {
    return isReturning(session, player.id) ? resumeIfPossible(session, player.id) : session;
  }
  if (session.status !== "waiting") throw new HttpError(409, "К этой игре уже нельзя присоединиться");
  const second = session.firstPlayer === "R" ? "B" : "R";
  session.seats.push({ id: player.id, name: player.name, color: second });
  session.status = "playing";
  // Партия началась — первый ход получает полные TURN_MS, а не остаток ожидания.
  session.turnStartedAt = Date.now();
  return session;
}

function leaveGame(id, playerId) {
  const session = games.get(id);
  if (!session) return;
  if (session.status !== "waiting") throw new HttpError(409, "Партия уже идёт — выход невозможен");
  if (!seatOf(session, playerId)) return;
  games.delete(id);
}

function act(id, playerId, action) {
  const session = games.get(id);
  if (!session) throw new HttpError(404, "Игра не найдена — обновите список игр");
  const seat = seatOf(session, playerId);
  if (!seat) throw new HttpError(403, "Вы не участник этой игры");
  if (session.status === "waiting") throw new HttpError(409, "Ожидаем второго игрока");
  if (session.state.finished) throw new HttpError(409, "Партия уже завершена");
  // Сначала проверяем таймер: опоздавший клик уже не попадает в свой ход.
  expireTurn(session);
  if (session.state.finished) throw new HttpError(409, "Партия уже завершена");

  const previous = { current: session.state.current, bonus: session.turn.bonus };
  let state = session.state;
  let turn = session.turn;

  switch (action?.type) {
    case "click":
      if (state.current !== seat.color) throw new HttpError(409, "Сейчас ход соперника");
      ({ state, turn } = engine.clickCell(state, turn, action.at));
      break;
    case "cancel":
      if (state.current !== seat.color) throw new HttpError(409, "Сейчас ход соперника");
      ({ state, turn } = engine.cancelTurn(state, turn));
      break;
    case "offer-finish":
      // Предлагает тот, кто нажал кнопку, а не тот, чей сейчас ход.
      state = engine.offerFinish(state, seat.color);
      break;
    case "respond-finish":
      if (!state.finishOffer) throw new HttpError(409, "Никто не предлагал закончить игру");
      if (state.finishOffer === seat.color) throw new HttpError(409, "На предложение отвечает соперник");
      ({ state } = engine.respondToFinish(state, action.accept));
      turn = engine.emptyTurn();
      break;
    default:
      throw new HttpError(400, "Неизвестное действие");
  }

  session.state = state;
  session.turn = turn;
  session.status = state.finished ? "finished" : "playing";
  if (state.finished) markFinished(session);
  // Таймер хода сбрасывается только когда ход действительно сменился (или партия
  // окончена): клики внутри своего хода его не продлевают.
  if (state.finished || state.current !== previous.current || turn.bonus !== previous.bonus) {
    resetTurnTimer(session);
  }
  delete session.notice;
  return session;
}

/**
 * Истечение времени на ход.
 *
 * Время отсчитывается от начала хода; intermediate-клики (стена, отмена) его не
 * продлевают. Если игрок не уложился, ход переходит сопернику — как при
 * ручной передаче хода. Проверяется на каждом запросе к партии.
 */
function expireTurn(session, now = Date.now()) {
  if (session.status !== "playing" || session.state.finished) return false;
  const started = session.turnStartedAt ?? session.createdAt;
  const limit = session.turnMs ?? TURN_MS;
  if (now - started < limit) return false;

  const passed = engine.passTurn(session.state, session.turn);
  session.state = passed.state;
  session.turn = passed.turn;
  session.turnStartedAt = now;
  session.status = passed.state.finished ? "finished" : "playing";
  if (session.status === "finished") markFinished(session, now);
  session.notice =
    passed.event.type === "turn-timeout"
      ? `Время на ход вышло — ход переходит игроку «${passed.event.next === "R" ? "красный" : "чёрный"}».`
      : "Время на ход вышло.";
  return true;
}

/** Начало нового хода: таймер отсчитывается заново. */
function resetTurnTimer(session, now = Date.now()) {
  session.turnStartedAt = now;
}

/** Запоминание времени завершения партии: оно показывается в списке игр. */
function markFinished(session, now = Date.now()) {
  session.finishedAt = now;
}

/**
 * Наблюдение за вышедшими игроками.
 *
 * Клиент опрашивает партию и счётчик онлайна, поэтому «молчание» игрока дольше
 * DISCONNECT_MS означает, что игрок ушёл. Отсчёт идёт по самому молчаливому
 * участнику: опрос оставшегося игрока не должен поддерживать жизнь партии.
 * Партия ожидания в этом случае удаляется, а начатая — завершается с причиной
 * disconnect: итог определяется по площади (победитель или ничья).
 */
function sweepDisconnects() {
  const now = Date.now();

  for (const session of games.values()) {
    if (session.status === "finished") continue;
    const marks = session.lastSeen ?? {};
    const last = Math.min(...session.seats.map((seat) => marks[seat.id] ?? session.createdAt));
    if (now - last < DISCONNECT_MS) continue;

    if (session.status === "waiting") {
      games.delete(session.id);
      continue;
    }

    const finished = engine.finishGame(session.state);
    // Сохраняем партию до выхода: вернувшийся игрок продолжит с этого места.
    session.resume = { state: session.state, turn: session.turn, at: now };
    session.state = finished.state;
    session.turn = finished.turn;
    session.status = "finished";
    session.endReason = "disconnect";
    markFinished(session, now);
  }

  for (const [id, at] of seen) if (now - at > ONLINE_TTL_MS) seen.delete(id);
}

setInterval(sweepDisconnects, SWEEP_MS).unref();

/* --- HTTP --- */

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

async function serveStatic(res, urlPath) {
  const relative = normalize(decodeURIComponent(urlPath)).replace(/^([/\\])+/, "");
  let file = join(BUILD, relative || "index.html");
  if (!file.startsWith(BUILD)) throw new HttpError(403, "Доступ запрещён");

  try {
    if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": MIME[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    // SPA: неизвестные пути отдаём из index.html.
    try {
      const body = await readFile(join(BUILD, "index.html"));
      res.writeHead(200, { "Content-Type": MIME[".html"] });
      res.end(body);
    } catch {
      throw new HttpError(404, "Сборка не найдена. Выполните npm run build");
    }
  }
}

async function route(req, res) {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname.replace(/\/$/, "") || "/";
  const isApi = path.startsWith("/api/");
  const method = req.method ?? "GET";

  if (isApi) {
    // Идентификатор клиента приходит заголовком или параметром запроса
    // (используется счётчиком онлайна).
    touch(
      (typeof req.headers["x-player-id"] === "string" && req.headers["x-player-id"]) ||
        url.searchParams.get("playerId") ||
        undefined,
    );
    const body = method === "POST" ? await readJson(req) : {};

    if (path === "/api/online" && method === "GET") {
      const now = Date.now();
      for (const [id, at] of seen) if (now - at > ONLINE_TTL_MS) seen.delete(id);
      return sendJson(res, 200, { online: seen.size });
    }
    if (path === "/api/games" && method === "GET") {
      return sendJson(res, 200, [...games.values()].sort((a, b) => b.createdAt - a.createdAt).map(summary));
    }
    if (path === "/api/games" && method === "POST") {
      const player = playerFrom(body.player, req.headers["x-player-id"]);
      touch(player.id);
      return sendJson(res, 201, createGame(body.size, player, body.turnMs, body.treasureCount));
    }

    const match = path.match(/^\/api\/games\/([\w-]+)(\/.*)?$/);
    if (match) {
      const id = match[1];
      const tail = match[2] ?? "";
      if (!tail && method === "GET") {
        const playerId = url.searchParams.get("playerId");
        // «Вернулся» определяем до отметки «на связи» — по прошлому молчанию.
        const before = games.get(id);
        const returning = Boolean(playerId && before && isReturning(before, playerId));
        // Партия завершается не по таймеру, а на ближайшем опросе: так итог
        // появляется у оставшегося игрока сразу после истечения срока ожидания.
        sweepDisconnects();
        const session = games.get(id);
        if (!session) throw new HttpError(404, "Игра не найдена — обновите список игр");
        touchSeat(session, playerId);
        if (returning) {
          resumeIfPossible(session, playerId);
          touchSeat(session, playerId);
        }
        // Время на ход проверяем на опросе: клиент видит смену хода вовремя.
        expireTurn(session);
        // serverNow — время сервера: по нему клиент выравнивает свой таймер.
        return sendJson(res, 200, { ...session, serverNow: Date.now() });
      }
      if (tail === "/join" && method === "POST") {
        const player = playerFrom(body.player, req.headers["x-player-id"]);
        const session = joinGame(id, player);
        touchSeat(session, player.id);
        return sendJson(res, 200, session);
      }
      if (tail === "/leave" && method === "POST") {
        const playerId = typeof body.playerId === "string" ? body.playerId : req.headers["x-player-id"];
        leaveGame(id, playerId);
        res.writeHead(204);
        return res.end();
      }
      if (tail === "/actions" && method === "POST") {
        const playerId = typeof body.playerId === "string" ? body.playerId : req.headers["x-player-id"];
        const session = act(id, playerId, body.action);
        touchSeat(session, playerId);
        return sendJson(res, 200, session);
      }
    }
    throw new HttpError(404, "Неизвестный метод API");
  }

  if (method !== "GET") throw new HttpError(405, "Метод не поддерживается");
  return serveStatic(res, url.pathname);
}

const server = createServer((req, res) => {
  // Разрешаем разработку через CRA-дев-сервер на другом порту.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Player-Id");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  route(req, res).catch((error) => {
    const status = error instanceof HttpError ? error.status : 500;
    if (status === 500) console.error(error);
    sendJson(res, status, { error: error.message ?? "Внутренняя ошибка" });
  });
});

server.listen(PORT, "0.0.0.0", () => {
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((item) => item && item.family === "IPv4" && !item.internal)
    .map((item) => item.address)
    // Виртуальные адаптеры (VirtualBox, VMware) не нужны — они в конце списка.
    .sort((a, b) => Number(a.startsWith("192.168.56.")) - Number(b.startsWith("192.168.56.")));

  console.log(`Территории: сервер партии запущен на порту ${PORT}`);
  console.log("Откройте на других компьютерах и телефонах в той же сети:");
  for (const address of addresses) console.log(`  http://${address}:${PORT}`);
  console.log("  http://localhost:" + PORT);
  if (addresses.length === 0) console.log("  (сетевых адресов не найдено — проверьте подключение)");
});