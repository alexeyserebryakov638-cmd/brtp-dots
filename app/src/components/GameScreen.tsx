import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import Board, { COLOR_HEX } from "./Board";
import { useOnlineGame } from "../game/useOnlineGame";
import { usePlayer, playerWithName } from "../game/usePlayer";
import { colorName } from "../game/describe";
import type { GameSession } from "../services";
import { getGameServer } from "../services";
import { DEFAULT_TURN_MS } from "../services";
import { scoreTerritories } from "../engine";

const JOIN_ERRORS: Record<string, string> = {
  "name-taken": "Игрок с таким именем уже в этой партии. Придумайте другое имя.",
  "game-full": "В этой партии уже нет свободных мест.",
};

/**
 * Задержка перед меткой «нет на связи»: короткое молчание (обновление
 * страницы, просыпающийся телефон) не должно выглядеть как уход игрока.
 */
const OFFLINE_TAG_MS = 5000;

function joinErrorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : "";
  return JOIN_ERRORS[raw] ?? (raw || "Не удалось присоединиться");
}

/**
 * Сколько секунд соперник молчит, прежде чем партия будет завершена.
 * Возвращает длительность молчания в миллисекундах: ноль — соперник на связи.
 */
function silenceFor(session: GameSession, opponentId: string, now: number): number {
  const last = session.lastSeen?.[opponentId];
  if (!last) return 0;
  return Math.max(0, now - last);
}

/** Сколько секунд осталось до завершения партии из-за ухода соперника. */
function silenceLeft(session: GameSession, opponentId: string, now: number): number | null {
  const limit = session.disconnectMs;
  if (!limit || !session.lastSeen?.[opponentId]) return null;
  const left = Math.ceil((session.lastSeen[opponentId] + limit - now) / 1000);
  return left > 0 ? left : 0;
}

/** Сколько секунд осталось на текущий ход. */
function turnLeft(session: GameSession, now: number): number | null {
  const limit = session.turnMs;
  const started = session.turnStartedAt;
  if (!limit || !started) return null;
  const left = Math.ceil((started + limit - now) / 1000);
  return left > 0 ? left : 0;
}

/** Часть 3: партия между двумя игроками через сервер. */
const GameScreen: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { player } = usePlayer();
  const { session, myColor, isMyTurn, message, error, act } = useOnlineGame(id ?? "", player);
  const [joinError, setJoinError] = React.useState<string | null>(null);
  const [leaveError, setLeaveError] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  // Часы сервера могут отличаться от часов телефона: сдвиг считаем один раз
  // на ответ и применяем к таймеру, чтобы «вышел» совпадал с завершением партии.
  const clockOffset = React.useMemo(
    () => (session?.serverNow ? session.serverNow - Date.now() : 0),
    [session],
  );

  // Секундная стрелка для таймера ожидания соперника.
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!session) {
    return (
      <div className="layout">
        <p className="status">{error ?? "Загрузка партии..."}</p>
      </div>
    );
  }

  const seat = session.seats.find((item) => item.id === player.id);
  const score = scoreTerritories(session.state.territories, session.state.treasures);

  const join = async () => {
    try {
      await getGameServer().joinGame(session.id, playerWithName(player));
      setJoinError(null);
    } catch (err) {
      setJoinError(joinErrorText(err));
    }
  };

  const leave = async () => {
    try {
      await getGameServer().leaveGame(session.id, player.id);
      navigate("/games");
    } catch (err) {
      setLeaveError(err instanceof Error ? err.message : "Не удалось выйти из игры");
    }
  };

  return (
    <div className="layout">
      <section className="layout-main">
        <div className="toolbar">
          <button type="button" onClick={() => navigate("/games")}>
            К списку игр
          </button>
          <button type="button" onClick={() => act({ type: "cancel" })} disabled={!isMyTurn}>
            Отменить ход
          </button>
          <button
            type="button"
            onClick={() => act({ type: "offer-finish" })}
            disabled={session.status !== "playing" || !seat || Boolean(session.state.finishOffer)}
          >
            Предложить завершить
          </button>
        </div>

        {!seat && session.status === "waiting" && (
          <div className="card">
            <p>Партия ожидает второго игрока. Вы можете занять место за {colorName(session.firstPlayer === "R" ? "B" : "R")}.</p>
            <button type="button" onClick={() => void join()}>
              Присоединиться
            </button>
            {joinError && <p className="error">{joinError}</p>}
          </div>
        )}

        {!seat && session.status === "playing" && (
          <div className="card">
            <p>Партия уже идёт без вас.</p>
            <p className="hint">
              Если партия ваша, обновите страницу: место закреплено за вкладкой, а начатую
              партию можно продолжить в течение пяти минут после выхода.
            </p>
          </div>
        )}

        {seat && session.status === "waiting" && (
          <div className="card">
            <p>Партия создана и ожидает второго игрока. Её видно в списке на вкладке «По локальной сети».</p>
            <button type="button" onClick={() => void leave()}>
              Выйти из игры
            </button>
            <p className="hint">При выходе партия удаляется из списка ожидающих.</p>
            {leaveError && <p className="error">{leaveError}</p>}
          </div>
        )}

        <Board
          state={session.state}
          turn={session.turn}
          interactive={isMyTurn}
          onCellClick={(at) => act({ type: "click", at })}
        />

        <p className="status" role="status">
          {error ?? message}
        </p>
      </section>

      <aside className="layout-side">
        <h2>Партия #{session.id}</h2>
        <p>
          Поле {session.size}×{session.size}
        </p>
        <p>
          Время на ход: {Math.round((session.turnMs ?? DEFAULT_TURN_MS) / 1000)} с
        </p>
        {session.state.treasures.length > 0 && (
          <p>Клады: {session.state.treasures.length} (клетка = 5, половина = 2)</p>
        )}
        <p>
          Ваш цвет:{" "}
          {myColor ? (
            <strong style={{ color: COLOR_HEX[myColor] }}>{colorName(myColor)}</strong>
          ) : (
            "вы наблюдатель"
          )}
        </p>

        <h3>Игроки</h3>
        <ul className="players">
          {session.seats.map((item) => {
            const mine = item.id === player.id;
            const silentFor = mine ? 0 : silenceFor(session, item.id, now + clockOffset);
            const left =
              !mine && session.status === "playing" && silentFor >= OFFLINE_TAG_MS
                ? silenceLeft(session, item.id, now + clockOffset)
                : null;
            // Таймер хода: у того, кто сейчас ходит (в том числе у себя).
            const moveLeft =
              session.status === "playing" && session.state.current === item.color
                ? turnLeft(session, now + clockOffset)
                : null;
            return (
              <li key={item.id}>
                <span className="dot" style={{ background: COLOR_HEX[item.color] }} />
                {item.name}
                {mine && <span className="tag">вы</span>}
                {moveLeft !== null && (
                  <span className="tag">
                    {moveLeft > 0 ? `ход: ${moveLeft} с` : "время вышло"}
                  </span>
                )}
                {/* Метка появляется не раньше чем через 5 секунд молчания. */}
                {left !== null && (
                  <span className="tag">
                    {left > 0 ? `нет на связи: ${left} с` : "вышел"}
                  </span>
                )}
              </li>
            );
          })}
          {session.seats.length < 2 && (
            <li className="empty">Место за {colorName(session.firstPlayer === "R" ? "B" : "R")} свободно</li>
          )}
        </ul>

        <h3>Счёт</h3>
        <ul className="score">
          <li>
            <span>Красный</span>
            <strong>{score.R}</strong>
          </li>
          <li>
            <span>Чёрный</span>
            <strong>{score.B}</strong>
          </li>
        </ul>

        {session.state.finishOffer && seat && session.state.finishOffer !== myColor && (
          <div className="offer">
            <p>
              Соперник ({colorName(session.state.finishOffer)}) предлагает закончить игру.
            </p>
            <button type="button" onClick={() => act({ type: "respond-finish", accept: true })}>
              Согласен
            </button>
            <button type="button" onClick={() => act({ type: "respond-finish", accept: false })}>
              Отказаться
            </button>
          </div>
        )}

        {session.state.outcome && (
          <div className="outcome">
            <h3>Итог</h3>
            {session.state.outcome.winner === "draw" ? (
              <p>
                <strong>Ничья</strong>
              </p>
            ) : (
              <p>
                Победитель:{" "}
                <strong>{colorName(session.state.outcome.winner)}</strong>
              </p>
            )}
            {session.endReason === "disconnect" && (
              <p className="hint">Соперник вышел и не вернулся в отведённое время.</p>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};

export default GameScreen;