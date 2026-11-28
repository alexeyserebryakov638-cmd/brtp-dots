import React from "react";
import { MAX_TREASURES, MIN_TREASURES } from "../services";

interface TreasureSliderProps {
  /** Текущее количество кладов. */
  value: number;
  onChange: (count: number) => void;
}

/** Слайдер выбора количества кладов на поле: от 0 до 10 (часть 5 задания). */
const TreasureSlider: React.FC<TreasureSliderProps> = ({ value, onChange }) => (
  <div className="range-field">
    <div className="range-head">
      <span>Клады</span>
      <output>{value}</output>
    </div>
    <input
      type="range"
      min={MIN_TREASURES}
      max={MAX_TREASURES}
      step={1}
      value={value}
      aria-label="Количество кладов"
      onChange={(event) => onChange(Number(event.target.value))}
    />
    <div className="range-scale">
      <span>{MIN_TREASURES}</span>
      <span>{MAX_TREASURES}</span>
    </div>
  </div>
);

export default TreasureSlider;