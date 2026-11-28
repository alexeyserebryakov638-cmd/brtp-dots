import React, { useState } from "react";
import Board, { COLOR_HEX } from "./Board";
import SizeSlider from "./SizeSlider";
import TurnSlider from "./TurnSlider";
import TreasureSlider from "./TreasureSlider";
import { useHotSeat } from "../game/useHotSeat";
import { colorName } from "../game/describe";
import type { Color } from "../engine";
import { scoreTerritories } from "../engine";
import { DEFAULT_TREASURES, DEFAULT_TURN_MS } from "../services";

const SEATS: Color[] = ["R", "B"];

/**
 * Часть 2: два игрока за одним компьютером.
 *
 * Экран повторяет партию по локальной сети: те же настройки, панель игроков
 * с таймером хода, счёт и клады — чтобы режим отличался только тем, что оба
 * игрока сидят за одним компьютером.
 */
const HotSeatGame: React.FC = () => {
  const [size, setSize] = useState(10);
  const [turnMs, setTurnMs] = useState(DEFAULT_TURN_MS);
  const [treasures, setTreasures] = useState(DEFAULT_TREASURES);
  const game = useHotSeat(size, { turnMs, treasureCount: treasures });
  const { state, turn } = game;
  const score = scoreTerritories(state.territories, state.treasures);
  const canCancel = turn.phase !== "idle" && !state.finished;
  const moveLeft = state.finished ? null : game.turnLeft;

  return (
    <div className="layout">
      <section className="layout-main">
        <div className="card">
          <div className="create-row">
            <SizeSlider value={size} onChange={setSize} />
            <TurnSlider value={turnMs} onChange={setTurnMs} />
            <TreasureSlider value={treasures} onChange={setTreasures} />
            <button type="button" onClick={() => game.reset(size, treasures)}>
              Новая партия
            </button>
          </div>
        </div>

        <div className="toolbar">
          <button type="button" onClick={game.cancel} disabled={!canCancel}>
            Отменить ход
          </button>
          <button type="button" onClick={game.offer} disabled={state.finished || Boolean(state.finishOffer)}>
            Предложить завершить
          </button>
        </div>

        <Board state={state} turn={turn} interactive={!state.finished} onCellClick={game.click} />

        <p className="status" role="status">
          {game.message}
        </p>
      </section>

      <aside className="layout-side">
        <h2>Партия за одним компьютером</h2>
        <p>
          Поле {state.size}×{state.size}
        </p>
        <p>Время на ход: {Math.round(turnMs / 1000)} с</p>
        {state.treasures.length > 0 && (
          <p>Клады: {state.treasures.length} (клетка = 5, половина = 2)</p>
        )}

        <h3>Игроки</h3>
        <ul className="players">
          {SEATS.map((color) => (
            <li key={color}>
              <span className="dot" style={{ background: COLOR_HEX[color] }} />
              {colorName(color)}
              {/* Таймер хода у того, кто сейчас ходит. */}
              {state.current === color && moveLeft !== null && (
                <span className="tag">{moveLeft > 0 ? `ход: ${moveLeft} с` : "время вышло"}</span>
              )}
            </li>
          ))}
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

        {state.finishOffer && (
          <div className="offer">
            <p>Игрок «{colorName(state.finishOffer)}» предлагает закончить игру.</p>
            <button type="button" onClick={() => game.respond(true)}>
              Согласен
            </button>
            <button type="button" onClick={() => game.respond(false)}>
              Отказаться
            </button>
          </div>
        )}

        {state.outcome && (
          <div className="outcome">
            <h3>Итог</h3>
            <p>
              Победитель:{" "}
              <strong>
                {state.outcome.winner === "draw" ? "ничья" : colorName(state.outcome.winner)}
              </strong>
            </p>
          </div>
        )}

        <h3>Как играть</h3>
        <ol className="rules">
          <li>Клик по свободному пересечению ставит вашу точку.</li>
          <li>Повторный клик по своей точке передаёт ход.</li>
          <li>Клик по своей уже стоящей точке начинает стену.</li>
          <li>Замкните стену из своих точек — получите дополнительный ход (один за раз).</li>
          <li>Не уложились во время на ход — ход переходит сопернику.</li>
          <li>Нельзя заходить внутрь любой захваченной территории.</li>
        </ol>
      </aside>
    </div>
  );
};

export default HotSeatGame;