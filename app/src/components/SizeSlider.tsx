import React from "react";
import { MAX_SIZE, MIN_SIZE } from "../engine";

interface SizeSliderProps {
  /** Текущий размер поля. */
  value: number;
  onChange: (size: number) => void;
}

/** Слайдер выбора размера поля: 4–20 клеток (требование части 2 задания). */
const SizeSlider: React.FC<SizeSliderProps> = ({ value, onChange }) => (
  <div className="range-field">
    <div className="range-head">
      <span>Размер поля</span>
      <output>{`${value} × ${value}`}</output>
    </div>
    <input
      type="range"
      min={MIN_SIZE}
      max={MAX_SIZE}
      step={1}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    />
    <div className="range-scale">
      <span>{MIN_SIZE}</span>
      <span>{MAX_SIZE}</span>
    </div>
  </div>
);

export default SizeSlider;