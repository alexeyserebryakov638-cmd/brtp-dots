import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import GameForm from "./GameForm";
import { getGameServer } from "../services";
import type { GameSummary } from "../services";
import { DEFAULT_TURN_MS } from "../services";
import { usePlayer, playerWithName } from "../game/usePlayer";
import { formatFinishTime } from "../game/describe";

const POLL_INTERVAL = 2000;

const STATUS_TEXT: Record<GameSummary["status"], string> = {
  waiting: "ожидает второго игрока",
  playing: "идёт игра",
  finished: "завершена",
};

const JOIN_ERRORS: Record<string, string> = {
  "name-taken": "Игрок с таким именем уже в этой партии. Выберите другое имя.",
  "game-full": "В этой партии уже нет свободных мест.",
};

/** Лобби: создание игры и список партий, ожидающих второго участника (часть 3). */
const GameList: React.FC = () => {
  const navigate = useNavigate();
  const { player, setName } = usePlayer();
  const [games, setGames] = useState<GameSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setGames(await getGameServer().listGames());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить список игр");
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), POLL_INTERVAL);
    return () => window.clearInterval(timer);
  }, [load]);

  const join = async (id: string) => {
    try {
      const session = await getGameServer().joinGame(id, playerWithName(player));
      navigate(`/games/${session.id}`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      setError(JOIN_ERRORS[raw] ?? (raw || "Не удалось присоединиться"));
    }
  };

  return (
    <div className="layout">
      <section className="layout-main">
        <div className="card">
          <label className="toolbar-field">
            Ваше имя
            <input value={player.name} onChange={(event) => setName(event.target.value)} placeholder="Игрок" />
          </label>
          <p className="hint">
            Имя должно быть уникальным в рамках партии. Если оставить поле пустым,
            игра запишет вас как «Игрок».
          </p>
        </div>

        <GameForm player={player} onCreated={(session) => navigate(`/games/${session.id}`)} />

        <div className="card">
          <h2>Список игр</h2>
          {error && <p className="error">{error}</p>}
          {games.length === 0 ? (
            <p>Пока нет ни одной партии — создайте первую.</p>
          ) : (
            <ul className="games">
              {games.map((game) => {
                const mine = game.seats.some((seat) => seat.id === player.id);
                const waiting = game.status === "waiting";
                const turnSeconds = Math.round((game.turnMs ?? DEFAULT_TURN_MS) / 1000);
                const treasures = game.treasureCount ?? 0;
                // Время завершения показываем только у завершённых партий.
                const finished = game.finishedAt ? ` · ${formatFinishTime(game.finishedAt)}` : "";
                return (
                  <li key={game.id}>
                    <span>
                      #{game.id} · поле {game.size}×{game.size} · ход {turnSeconds} с
                      {treasures > 0 ? ` · кладов: ${treasures}` : ""} · {STATUS_TEXT[game.status]}
                      {finished}
                      {game.seats.length > 0 &&
                        ` · ${game.seats.map((seat) => seat.name).join(" против ")}`}
                    </span>
                    <button type="button" onClick={() => navigate(`/games/${game.id}`)}>
                      {mine ? "Продолжить" : "Открыть"}
                    </button>
                    {waiting && !mine && (
                      <button type="button" onClick={() => void join(game.id)}>
                        Присоединиться
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <aside className="layout-side">
        <h2>Игра по локальной сети</h2>
        <p>
          Создайте партию: она появится в списке ожидающих, и второй игрок сможет
          подключиться к ней из своей игры.
        </p>
        <ol className="rules">
          <li>Укажите своё имя, размер поля от 4 до 20, время на ход (5–60 секунд) и количество кладов (0–10).</li>
          <li>Нажмите «Создать игру» — партия попадёт в список ожидающих.</li>
          <li>Второй игрок выбирает её в списке и нажимает «Присоединиться».</li>
          <li>Первый ход определяется случайно, цвета выдаются автоматически.</li>
          <li>Завершить партию досрочно можно по взаимному согласию.</li>
        </ol>
        <p className="hint">
          Ход доступен только в свой цвет. Имена в одной партии уникальны.
        </p>
      </aside>
    </div>
  );
};

export default GameList;