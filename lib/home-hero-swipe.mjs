export function getSwipeDirection(startX, startY, endX, endY) {
  const deltaX = endX - startX;
  const horizontalDistance = Math.abs(deltaX);
  const verticalDistance = Math.abs(endY - startY);

  if (horizontalDistance < 40 || horizontalDistance < verticalDistance * 1.5) return null;
  return deltaX < 0 ? "next" : "previous";
}

export function getWrappedSlideIndex(activeIndex, delta, slideCount) {
  if (!Number.isInteger(slideCount) || slideCount < 1) return 0;
  return ((activeIndex + delta) % slideCount + slideCount) % slideCount;
}
