import { useCallback, useEffect, useState } from "react";
import type { Coord, GameState, Turn } from "../engine";
import { cancelTurn, clickCell, createGame, emptyTurn, offerFinish, passTurn, respondToFinish } from "../engine";
import { describeEvent } from "./describe";

export interface HotSeatOptions {
  /** Длительность хода, мс: не уложился — ход переходит сопернику. */
  turnMs: number;
  /** Сколько кладов спрятать на поле (часть 5 задания). */
  treasureCount: number;
}

export interface HotSeatGame {
  state: GameState;
  turn: Turn;
  message: string;
  /** Сколько секунд осталось на текущий ход. */
  turnLeft: number;
  click: (at: Coord) => void;
  cancel: () => void;
  offer: () => void;
  respond: (accept: boolean) => void;
  reset: (size?: number, treasureCount?: number) => void;
}

type ApplyResult = { state: GameState; turn: Turn; event: Parameters<typeof describeEvent>[0] };

/**
 * Партия двух игроков за одним компьютером (часть 2 задания).
 *
 * Правила и оформление те же, что и в игре по локальной сети: есть таймер хода
 * (не уложился — ход переходит сопернику) и клады, поэтому партия за одним
 * компьютером и партия между компьютерами выглядят одинаково.
 */
export function useHotSeat(initialSize: number, options: HotSeatOptions): HotSeatGame {
  const { turnMs, treasureCount } = options;
  const [state, setState] = useState<GameState>(() => createGame(initialSize, "R", treasureCount));
  const [turn, setTurn] = useState<Turn>(emptyTurn);
  const [message, setMessage] = useState("Кликните по свободному пересечению, чтобы поставить точку.");
  const [turnStartedAt, setTurnStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  const apply = useCallback(
    (result: ApplyResult) => {
      setState(result.state);
      setTurn(result.turn);
      setMessage(describeEvent(result.event, result.state.current));
      // Таймер хода сбрасывается только когда ход действительно сменился
      // (или партия окончена): клики внутри своего хода его не продлевают.
      const changed =
        result.state.finished || result.state.current !== state.current || result.turn.bonus !== turn.bonus;
      if (changed) {
        const at = Date.now();
        setTurnStartedAt(at);
        setNow(at);
      }
    },
    [state, turn],
  );

  /** Истечение времени на ход: ход переходит сопернику без постановки точки. */
  const expire = useCallback(
    (at: number) => {
      if (state.finished || turnMs <= 0 || at - turnStartedAt < turnMs) return;
      const passed = passTurn(state, turn);
      setState(passed.state);
      setTurn(passed.turn);
      setTurnStartedAt(at);
      setNow(at);
      setMessage(describeEvent(passed.event, passed.state.current));
    },
    [state, turn, turnStartedAt, turnMs],
  );

  // Секундная стрелка таймера хода.
  useEffect(() => {
    if (state.finished) return;
    const timer = window.setInterval(() => {
      const at = Date.now();
      setNow(at);
      expire(at);
    }, 500);
    return () => window.clearInterval(timer);
  }, [expire, state.finished]);

  const click = useCallback((at: Coord) => apply(clickCell(state, turn, at)), [apply, state, turn]);
  const cancel = useCallback(() => apply(cancelTurn(state, turn)), [apply, state, turn]);
  const offer = useCallback(() => setState(offerFinish(state)), [state]);
  const respond = useCallback((accept: boolean) => apply(respondToFinish(state, accept)), [apply, state]);

  const reset = useCallback(
    (size?: number, treasures?: number) => {
      const at = Date.now();
      setState(createGame(size ?? state.size, "R", treasures ?? treasureCount));
      setTurn(emptyTurn());
      setTurnStartedAt(at);
      setNow(at);
      setMessage("Новая партия. Кликните по свободному пересечению.");
    },
    [state.size, treasureCount],
  );

  const turnLeft = state.finished ? 0 : Math.max(0, Math.ceil((turnStartedAt + turnMs - now) / 1000));

  return { state, turn, message, turnLeft, click, cancel, offer, respond, reset };
}