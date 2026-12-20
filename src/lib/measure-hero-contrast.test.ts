import assert from "node:assert/strict";
import { test } from "node:test";
import { splitLayout } from "../../scripts/measure-hero-contrast.mjs";

const TEXTS = { kicker: "Κλινική", name: "Ιωάννης", specialty: "Ουρολόγος", trust: "Ιδιωτικό ιατρείο.", filled: "Κλείστε ραντεβού", outline: "Καλέστε μας" };
type Box = { y: number; h: number };
type Boxes = Record<"kicker" | "name" | "specialty" | "trust" | "filled" | "outline", Box[]>;
const layout = (width: number) => splitLayout(width, TEXTS, undefined).boxes as unknown as Boxes;
const top = (boxes: Box[]) => boxes[0].y;

test("the split contrast model stacks the phone in DOM order (kicker, name, specialty, portrait, buttons, trust line) and the desktop left column trust line before buttons", () => {
  const phone = layout(390);
  const phoneOrder = [phone.kicker, phone.name, phone.specialty, phone.filled, phone.trust].map(top);
  assert.deepEqual([...phoneOrder].sort((a, b) => a - b), phoneOrder, "phone: buttons come before the trust line");
  // The portrait (at most 384 px, 40 px gap) sits between the specialty and the buttons.
  const specialtyBottom = phone.specialty[0].y + phone.specialty[0].h;
  assert.ok(phone.filled[0].y - specialtyBottom >= 40 + 300, "phone: room for the portrait above the buttons");
  const desktop = layout(1280);
  assert.ok(top(desktop.trust) < top(desktop.filled), "desktop: trust line, then buttons");
});
