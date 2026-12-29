import test from "node:test";
import assert from "node:assert/strict";
import {
  posterCanvasSize,
  POSTER_MAX_EDGE,
  POSTER_MAX_PIXELS,
  POSTER_WIDTH,
} from "../web/src/utils/templatePoster.js";

test("ordinary posters retain their full export size", () => {
  for (const height of [1280, 2429, 2648])
    assert.deepEqual(posterCanvasSize(height), {
      width: POSTER_WIDTH,
      height,
      scale: 1,
    });
});

test("tall posters remain within edge and pixel budgets without changing composition ratio", () => {
  for (const height of [8552, 40040, 984680]) {
    const size = posterCanvasSize(height);
    assert.ok(size.width > 0 && size.height > 0);
    assert.ok(size.width <= POSTER_MAX_EDGE && size.height <= POSTER_MAX_EDGE);
    assert.ok(size.width * size.height <= POSTER_MAX_PIXELS);
    assert.ok(Math.abs(size.width - POSTER_WIDTH * size.scale) < 1);
    assert.ok(Math.abs(size.height - height * size.scale) < 1);
  }
});
