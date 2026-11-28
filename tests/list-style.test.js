// @ts-nocheck
// A list's icon and colour (src/lib/logic/list-style.ts): unknown ids fall back, and every icon is in the sprite.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cleanColor,
  cleanIcon,
  colorVar,
  iconSymbol,
  LIST_COLORS,
  LIST_ICONS,
  listLetter,
} from "../src/lib/logic/list-style.ts";

test("known ids pass, anything else is null", () => {
  assert.equal(cleanIcon("huis"), "huis");
  assert.equal(cleanIcon("raket"), null);
  assert.equal(cleanIcon(undefined), null);
  assert.equal(cleanColor("blou"), "blou");
  assert.equal(cleanColor("#ff0000"), null);
});

test("an unknown colour is grey, an unknown icon shows the letter", () => {
  assert.equal(colorVar("pers"), "var(--color-list-pers)");
  assert.equal(colorVar("turkoois"), "var(--color-list-grys)");
  assert.equal(colorVar(null), "var(--color-list-grys)");
  assert.equal(iconSymbol("boek"), "list-boek");
  assert.equal(iconSymbol("raket"), null);
});

test("the letter is the first letter or digit of the name", () => {
  assert.equal(listLetter("boekklub"), "B");
  assert.equal(listLetter("  ëtes"), "Ë");
  assert.equal(listLetter("#2 Projek"), "2");
  assert.equal(listLetter(""), "?");
  assert.equal(listLetter(null), "?");
});

test("the set is 24 icons and 8 colours, each with a sprite symbol and a CSS colour", () => {
  assert.equal(LIST_ICONS.length, 24);
  assert.equal(LIST_COLORS.length, 8);
  const sprite = readFileSync(new URL("../static/icons.svg", import.meta.url), "utf8");
  for (const icon of LIST_ICONS) assert.ok(sprite.includes(`id="list-${icon}"`), `list-${icon} missing`);
  const css = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");
  for (const color of LIST_COLORS) {
    assert.equal(
      css.split(`--color-list-${color}:`).length - 1,
      2,
      `--color-list-${color} needs a dark and light value`,
    );
  }
});

test("every icon and colour has a translation in both languages", () => {
  for (const lang of ["af", "en"]) {
    const source = readFileSync(new URL(`../src/lib/display/translations/${lang}.ts`, import.meta.url), "utf8");
    for (const icon of LIST_ICONS) assert.ok(source.includes(`list_icon_${icon}:`), `${lang}: list_icon_${icon}`);
    for (const color of LIST_COLORS) assert.ok(source.includes(`list_color_${color}:`), `${lang}: list_color_${color}`);
  }
});
