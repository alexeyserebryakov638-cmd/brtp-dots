import React, { useState } from "react";
import SizeSlider from "./SizeSlider";
import TurnSlider from "./TurnSlider";
import TreasureSlider from "./TreasureSlider";
import { getGameServer } from "../services";
import { playerWithName } from "../game/usePlayer";
import type { GameSession, Player } from "../services";
import { DEFAULT_TREASURES, DEFAULT_TURN_MS } from "../services";

interface GameFormProps {
  player: Player;
  onCreated: (session: GameSession) => void;
}

/** Создание партии: размер поля 4–20, время на ход 5–60 секунд, 0–10 кладов. */
const GameForm: React.FC<GameFormProps> = ({ player, onCreated }) => {
  const [size, setSize] = useState(10);
  const [turnMs, setTurnMs] = useState(DEFAULT_TURN_MS);
  const [treasures, setTreasures] = useState(DEFAULT_TREASURES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const session = await getGameServer().createGame(size, playerWithName(player), turnMs, treasures);
      onCreated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать игру");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={submit}>
      <h2>Новая игра</h2>
      <div className="create-row">
        <SizeSlider value={size} onChange={setSize} />
        <TurnSlider value={turnMs} onChange={setTurnMs} />
        <TreasureSlider value={treasures} onChange={setTreasures} />
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Создание..." : "Создать игру"}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  );
};

export default GameForm;