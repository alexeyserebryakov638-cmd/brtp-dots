import React from "react";
import { MAX_TURN_MS, MIN_TURN_MS } from "../services";

interface TurnSliderProps {
  /** Текущая длительность хода, мс. */
  value: number;
  onChange: (turnMs: number) => void;
}

/** Слайдер выбора длительности хода: от 5 до 60 секунд. */
const TurnSlider: React.FC<TurnSliderProps> = ({ value, onChange }) => {
  const seconds = Math.round(value / 1000);
  return (
    <div className="range-field">
      <div className="range-head">
        <span>Время на ход</span>
        <output>{`${seconds} с`}</output>
      </div>
      <input
        type="range"
        min={MIN_TURN_MS / 1000}
        max={MAX_TURN_MS / 1000}
        step={1}
        value={seconds}
        aria-label="Время на ход, секунды"
        onChange={(event) => onChange(Number(event.target.value) * 1000)}
      />
      <div className="range-scale">
        <span>{`${MIN_TURN_MS / 1000} с`}</span>
        <span>{`${MAX_TURN_MS / 1000} с`}</span>
      </div>
    </div>
  );
};

export default TurnSlider;