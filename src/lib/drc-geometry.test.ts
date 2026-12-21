import { describe, expect, it } from "vitest";
import { isCoordinateInDrc } from "./drc-geometry";

describe("DRC map boundaries", () => {
  it.each([
    [-4.325, 15.322],
    [-1.679, 29.223],
    [-11.664, 27.479],
  ])("includes DRC city coordinates %s, %s", (latitude, longitude) => {
    expect(isCoordinateInDrc(latitude, longitude)).toBe(true);
  });

  it.each([
    [0.3476, 32.5825],
    [0, 0],
    [48.8566, 2.3522],
  ])("excludes coordinates outside the DRC %s, %s", (latitude, longitude) => {
    expect(isCoordinateInDrc(latitude, longitude)).toBe(false);
  });
});
