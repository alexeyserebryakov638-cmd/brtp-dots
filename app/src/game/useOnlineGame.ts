import { useCallback, useEffect, useState } from "react";
import type { Color } from "../engine";
import { getGameServer } from "../services";
import type { GameAction, GameSession, Player } from "../services";

const POLL_INTERVAL = 1200;

/** Короткое описание состояния партии для строки статуса. */
export function describeSession(session: GameSession, playerId: string): string {
  if (session.status === "waiting") return "Ожидаем второго игрока...";
  if (session.state.finished) {
    return session.endReason === "disconnect"
      ? "Партия завершена: соперник вышел и не вернулся."
      : "Партия завершена.";
  }
  // Разовое сообщение сервера: например, о том, что время на ход вышло.
  if (session.notice) return session.notice;
  const mySeat = session.seats.find((seat) => seat.id === playerId);
  if (!mySeat) return "Вы наблюдатель: партия уже идёт без вас.";
  if (session.state.finishOffer) {
    return session.state.finishOffer === mySeat.color
      ? "Вы предложили закончить игру — ждём ответа соперника."
      : "Соперник предлагает закончить игру.";
  }
  if (session.state.current !== mySeat.color) return "Ход соперника.";
  if (session.turn.phase === "wall") return `Стена: ${session.turn.wall.length} точек. Замкните её или отмените ход.`;
  if (session.turn.phase === "placed") return "Кликните по поставленной точке, чтобы передать ход.";
  return "Ваш ход: поставьте точку или начните стену от своей точки.";
}

export interface OnlineGame {
  session: GameSession | null;
  myColor: Color | null;
  isMyTurn: boolean;
  message: string;
  error: string | null;
  act: (action: GameAction) => void;
  refresh: () => void;
}

/** Партия через сервер (часть 3): опрос состояния и отправка действий. */
export function useOnlineGame(gameId: string, player: Player): OnlineGame {
  const [session, setSession] = useState<GameSession | null>(null);
  const [message, setMessage] = useState("Загрузка партии...");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const loaded = await getGameServer().getGame(gameId, player.id);
      setSession(loaded);
      setMessage(describeSession(loaded, player.id));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить партию");
    }
  }, [gameId, player.id]);

  useEffect(() => {
    // Пока идентификатор вкладки не готов, сервер не знает, кто мы: не опрашиваем
    // партию, иначе на миг показывается «вы наблюдатель».
    if (!player.id) {
      setMessage("Загрузка партии...");
      return;
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL);
    return () => window.clearInterval(timer);
  }, [refresh, player.id]);

  const act = useCallback(
    async (action: GameAction) => {
      const previous = session;
      try {
        const updated = await getGameServer().act(gameId, player.id, action);
        setSession(updated);
        setMessage(describeSession(updated, player.id));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Действие не выполнено");
        if (previous) setMessage(describeSession(previous, player.id));
      }
    },
    [gameId, player.id, session],
  );

  const myColor = session?.seats.find((seat) => seat.id === player.id)?.color ?? null;
  const isMyTurn = Boolean(session && myColor && session.state.current === myColor && session.status === "playing");

  return { session, myColor, isMyTurn, message, error, act, refresh };
}