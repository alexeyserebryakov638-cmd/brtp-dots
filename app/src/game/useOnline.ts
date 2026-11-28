/**
 * Счётчик онлайна для локального режима.
 *
 * В локальном режиме (по умолчанию) онлайн считается по меткам присутствия
 * в localStorage: каждый клиент (вкладка) раз в несколько секунд обновляет
 * свою метку, более старые метки считаются устаревшими. Синхронизация между
 * вкладками — BroadcastChannel и событие storage.
 *
 * При REACT_APP_SERVER=http счётчик спрашивает сервер (GET /api/online), и
 * тогда это действительно игроки на разных компьютерах в локальной сети.
 */
import { useEffect, useState } from "react";
import { fetchOnline } from "../services/http";

const PRESENCE_KEY = "kakaton.presence.v1";
const CHANNEL_NAME = "kakaton.presence";
/** Период обновления своей метки (и опроса сервера). */
const HEARTBEAT_MS = 4000;
/** Через сколько молчания клиент считается ушедшим. */
const TTL_MS = 12000;
/** В сетевом режиме онлайн держит сервер. */
const IS_HTTP = process.env.REACT_APP_SERVER === "http";

type Presence = Record<string, number>;

function readPresence(): Presence {
  try {
    const raw = window.localStorage.getItem(PRESENCE_KEY);
    return raw ? (JSON.parse(raw) as Presence) : {};
  } catch {
    return {};
  }
}

function writePresence(value: Presence): void {
  try {
    window.localStorage.setItem(PRESENCE_KEY, JSON.stringify(value));
  } catch {
    // Приватный режим: онлайн остаётся хотя бы «1» для текущей вкладки.
  }
}

/** Число клиентов, обновлявших метку не позже TTL_MS назад. */
function countAlive(now: number): number {
  const alive = Object.values(readPresence()).filter((seen) => now - seen < TTL_MS);
  return Math.max(alive.length, 1);
}

/** Счётчик игроков онлайн: обновляется вместе с presence-метками. */
export function useOnlineCount(playerId: string): number {
  const [online, setOnline] = useState(1);

  useEffect(() => {
    if (!playerId) return;
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(CHANNEL_NAME);
    }

    const beat = () => {
      // В сетевом режиме метки не нужны: онлайн считает сервер.
      if (IS_HTTP) {
        void fetchOnline(playerId)
          .then(setOnline)
          .catch(() => setOnline(1));
        return;
      }
      const now = Date.now();
      const presence = readPresence();
      // Чистим устаревшие записи, чтобы файл не рос.
      const fresh: Presence = {};
      for (const [id, seen] of Object.entries(presence)) {
        if (now - seen < TTL_MS) fresh[id] = seen;
      }
      fresh[playerId] = now;
      writePresence(fresh);
      channel?.postMessage("beat");
      setOnline(countAlive(now));
    };

    const refresh = () => setOnline(countAlive(Date.now()));

    beat();
    if (channel) channel.onmessage = refresh;
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", beat);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", beat);
      channel?.close();
      // Уход: убираем свою метку, остальные клиенты увидят это сразу.
      if (!IS_HTTP) {
        const presence = readPresence();
        delete presence[playerId];
        writePresence(presence);
      }
    };
  }, [playerId]);

  return online;
}