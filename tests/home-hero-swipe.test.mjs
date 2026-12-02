import assert from "node:assert/strict";
import test from "node:test";
import { getSwipeDirection, getWrappedSlideIndex } from "../lib/home-hero-swipe.mjs";

test("horizontal pointer gestures require 40px and a 1.5x horizontal-to-vertical ratio", () => {
  assert.equal(getSwipeDirection(100, 100, 60, 100), "next");
  assert.equal(getSwipeDirection(100, 100, 140, 100), "previous");
  assert.equal(getSwipeDirection(100, 100, 61, 100), null);
  assert.equal(getSwipeDirection(100, 100, 60, 127), null);
  assert.equal(getSwipeDirection(100, 100, 58, 128), "next");
  assert.equal(getSwipeDirection(100, 100, 142, 128), "previous");
  assert.equal(getSwipeDirection(100, 100, 142, 129), null);
});

test("swipe navigation wraps in both directions", () => {
  assert.equal(getWrappedSlideIndex(0, -1, 4), 3);
  assert.equal(getWrappedSlideIndex(3, 1, 4), 0);
  assert.equal(getWrappedSlideIndex(1, 1, 4), 2);
  assert.equal(getWrappedSlideIndex(1, -1, 4), 0);
  assert.equal(getWrappedSlideIndex(0, 1, 0), 0);
});
