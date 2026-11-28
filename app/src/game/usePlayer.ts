import { useCallback, useEffect, useState } from "react";
import type { Player } from "../services";
import { createPlayerId, PLAYER_ID_KEY, PLAYER_NAME_KEY } from "../services";

const IDENTITY_CHANNEL = "kakaton.identity";
/** Постоянный идентификатор браузера: живёт в localStorage. */
const PROFILE_KEY = "kakaton.profileId";

/** Идентификатор браузера: создаётся один раз и переживает закрытие вкладки. */
function profileId(): string {
  const stored = window.localStorage.getItem(PROFILE_KEY);
  if (stored) return stored;
  const created = createPlayerId();
  window.localStorage.setItem(PROFILE_KEY, created);
  return created;
}

/**
 * Проверяет, свободно ли значение.
 *
 * Основной способ — Web Locks API: блокировка выдаётся атомарно, поэтому две
 * вкладки не могут одновременно считать один id своим (в фоновых вкладках
 * таймеры BroadcastChannel тормозятся, и опрос по сообщениям ненадёжен).
 * Если locks недоступен, остаётся опрос через BroadcastChannel.
 */
function claim(candidate: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks
      .request(`kakaton.identity.${candidate}`, { ifAvailable: true }, (lock) => lock !== null)
      .catch(() => true);
  }

  if (typeof BroadcastChannel === "undefined") return Promise.resolve(true);

  return new Promise((resolve) => {
    const channel = new BroadcastChannel(IDENTITY_CHANNEL);
    const token = createPlayerId();
    let taken = false;

    channel.onmessage = (event: MessageEvent<{ id: string; token: string }>) => {
      const data = event.data;
      if (taken || !data || data.id !== candidate || data.token === token) return;
      taken = true;
      channel.close();
      resolve(false);
    };

    channel.postMessage({ id: candidate, token });
    window.setTimeout(() => {
      if (taken) return;
      taken = true;
      channel.close();
      resolve(true);
    }, 40);
  });
}

/**
 * Идентификатор вкладки.
 *
 * Постоянный идентификатор браузера (localStorage) даёт «профиль»: вернувшись
 * в комнату после перезагрузки или закрытия вкладки, игрок попадает на своё
 * место. Но при дублировании вкладки браузер копирует и sessionStorage, и общий
 * localStorage, поэтому одной вкладке достаётся базовый id, а остальным —
 * суффикс `-2`, `-3`: два игрока за одним браузером не склеиваются.
 */
async function resolvePlayerId(): Promise<string> {
  const base = profileId();
  const stored = window.sessionStorage.getItem(PLAYER_ID_KEY);

  // Уже сохранённый id переиспользуем, если он никем не занят.
  if (stored && (await claim(stored))) {
    window.sessionStorage.setItem(PLAYER_ID_KEY, stored);
    return stored;
  }

  if (await claim(base)) {
    window.sessionStorage.setItem(PLAYER_ID_KEY, base);
    return base;
  }

  for (let index = 2; index < 50; index += 1) {
    const candidate = `${base}-${index}`;
    if (await claim(candidate)) {
      window.sessionStorage.setItem(PLAYER_ID_KEY, candidate);
      return candidate;
    }
  }

  // Крайний случай: BroadcastChannel недоступен — берём свободный случайный id.
  const fallback = createPlayerId();
  window.sessionStorage.setItem(PLAYER_ID_KEY, fallback);
  return fallback;
}

/**
 * Игрок текущей вкладки: идентификатор свой у каждой вкладки, имя — то, что
 * ввёл пользователь (пустым оно и остаётся, чтобы поле можно было стереть).
 * Значение по умолчанию подставляется в момент создания партии или входа.
 */
export function usePlayer(): { player: Player; setName: (name: string) => void } {
  const [name, updateName] = useState(() => window.localStorage.getItem(PLAYER_NAME_KEY) ?? "");
  const [id, setId] = useState("");

  useEffect(() => {
    let alive = true;
    void resolvePlayerId().then((value) => {
      if (alive) setId(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  const setName = useCallback((value: string) => {
    // Ограничение длины — только на хранении, чтобы не мешать вводу.
    const trimmed = value.slice(0, 24);
    updateName(trimmed);
    window.localStorage.setItem(PLAYER_NAME_KEY, trimmed);
  }, []);

  return { player: { id, name }, setName };
}

/** Имя для партии: если поле пустое, берём значение по умолчанию. */
export function playerWithName(player: Player): Player {
  return { ...player, name: player.name.trim() || "Игрок" };
}