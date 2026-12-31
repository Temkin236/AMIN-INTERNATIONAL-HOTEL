import { expect, test } from "vitest";
import { roomDesign } from "@/lib/room-design";
test("a room only gets a 3D design with the same beds", () => {
  expect(roomDesign("1 double bed", 20)).toBe("double"); expect(roomDesign("1 king bed", "45")).toBe("suite"); expect(roomDesign("2 single beds", 22)).toBe("twin"); expect(roomDesign("1 double and 2 single beds", 32)).toBe("family");
  for (const x of ["3 single beds", "2 double beds", "", null, "bunk beds"]) expect(roomDesign(x, 30)).toBeNull();
});
