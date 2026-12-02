export type SwipeDirection = "next" | "previous" | null;

export declare function getSwipeDirection(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): SwipeDirection;

export declare function getWrappedSlideIndex(
  activeIndex: number,
  delta: -1 | 1,
  slideCount: number,
): number;
