import type { Color, GameEvent } from "../engine";

/** Человекочитаемое описание события движка для строки состояния. */
export function describeEvent(event: GameEvent, current: Color): string {
  switch (event.type) {
    case "point-placed":
      return `Точка поставлена (${event.at.x}, ${event.at.y}). Кликните по ней ещё раз, чтобы передать ход.`;
    case "turn-switched":
      return `Ход переходит к игроку «${event.next === "R" ? "красный" : "чёрный"}».`;
    case "wall-started":
      return "Стена начата: кликайте по соседним своим точкам и вернитесь в начальную.";
    case "wall-extended":
      return `Стена: ${event.length} точек.`;
    case "wall-removed":
      return `Последний шаг стены снят, осталось точек: ${event.length}.`;
    case "territory-captured":
      return event.bonus
        ? `Территория захвачена! Стёрто вложенных стен: ${event.captured}. Дополнительный ход игрока «${
            current === "R" ? "красный" : "чёрный"
          }».`
        : `Территория захвачена! Стёрто вложенных стен: ${event.captured}. Второй захват подряд — ход переходит сопернику.`;
    case "turn-canceled":
      return "Ход отменён.";
    case "turn-timeout":
      return `Время на ход вышло — ход переходит игроку «${event.next === "R" ? "красный" : "чёрный"}».`;
    case "game-finished":
      return `Игра окончена. Победитель: ${
        event.outcome.winner === "draw" ? "ничья" : event.outcome.winner === "R" ? "красный" : "чёрный"
      }.`;
    case "ignored":
      return IGNORED_TEXT[event.reason];
    default:
      return "";
  }
}

/** Пояснения к «проигнорированным» кликам. */
export const IGNORED_TEXT: Record<string, string> = {
  "game-finished": "Партия завершена.",
  "cell-outside": "Клик вне поля.",
  "cell-occupied": "Это пересечение уже занято точкой соперника.",
  "opponent-point": "Нельзя строить стену через точки соперника.",
  "not-adjacent": "Точки стены должны быть соседними (в том числе по диагонали).",
  "point-repeated": "Точка уже есть в стене.",
  "inside-territory": "Нельзя заходить внутрь территории — только по её границе.",
  "wall-too-short": "В замкнутой стене должно быть не меньше трёх точек.",
};

export function colorName(color: Color): string {
  return color === "R" ? "красный" : "чёрный";
}

/** Часы:минуты в местном времени. */
function clockOf(at: number): string {
  return new Date(at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

/** Та же дата, но короче: 27.11.2026. */
function dayOf(at: number): string {
  return new Date(at).toLocaleDateString("ru-RU");
}

/**
 * Когда завершилась партия: для сегодняшних — только время, для прошлых дней —
 * дата и время. `now` передаётся для тестов и выравнивания часов клиента.
 */
export function formatFinishTime(finishedAt: number, now: number = Date.now()): string {
  const sameDay = new Date(finishedAt).toDateString() === new Date(now).toDateString();
  return sameDay ? `завершена в ${clockOf(finishedAt)}` : `завершена ${dayOf(finishedAt)} в ${clockOf(finishedAt)}`;
}