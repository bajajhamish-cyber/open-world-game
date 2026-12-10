/**
 * Horizontal translation required to place the winning card under the centre
 * marker. Inputs are viewport-space measurements taken before the animation.
 */
export function packRollOffset(windowRect, winnerRect) {
  if (!windowRect || !winnerRect) throw new TypeError("Pack roll needs window and winner measurements.");
  const values = [windowRect.left, windowRect.width, winnerRect.left, winnerRect.width];
  if (!values.every(Number.isFinite) || windowRect.width <= 0 || winnerRect.width <= 0) {
    throw new RangeError("Pack roll measurements must be finite positive rectangles.");
  }
  return (windowRect.left + windowRect.width / 2) - (winnerRect.left + winnerRect.width / 2);
}
