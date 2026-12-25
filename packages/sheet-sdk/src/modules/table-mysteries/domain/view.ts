import { z } from "zod";
import { gmMystery, LIMITS, mystery } from "./model";
const view = z.discriminatedUnion("role", [
  z.strictObject({
    role: z.literal("gm"),
    mysteries: z.array(gmMystery).max(LIMITS.mysteries),
  }),
  z.strictObject({
    role: z.enum(["player", "spectator"]),
    mysteries: z.array(mystery).max(LIMITS.mysteries),
  }),
]);
export type MysteryView = z.infer<typeof view>;
export function parseMysteryView(raw: unknown): MysteryView {
  return view.parse(raw);
}
