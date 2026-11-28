import { colorName, formatFinishTime } from "./describe";

describe("formatFinishTime", () => {
  const now = new Date(2026, 10, 27, 15, 10).getTime();

  it("сегодня — только время", () => {
    const at = new Date(2026, 10, 27, 14, 5).getTime();
    expect(formatFinishTime(at, now)).toBe("завершена в 14:05");
  });

  it("в другой день — дата и время", () => {
    const at = new Date(2026, 10, 26, 23, 59).getTime();
    expect(formatFinishTime(at, now)).toBe("завершена 26.11.2026 в 23:59");
  });
});

describe("colorName", () => {
  it("называет цвета", () => {
    expect(colorName("R")).toBe("красный");
    expect(colorName("B")).toBe("чёрный");
  });
});