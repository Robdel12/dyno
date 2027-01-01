function containsHit(element, hit) {
  for (let node = hit; node; node = node.getRootNode().host)
    if (element === node || element.contains(node)) return true;
  return false;
}

function receivesPointer(element, x, y) {
  let hit = element.ownerDocument.elementFromPoint(x, y);
  while (hit?.shadowRoot) {
    let nested = hit.shadowRoot.elementFromPoint(x, y);
    if (!nested || nested === hit) break;
    hit = nested;
  }
  return containsHit(element, hit);
}

// Wrapped inline elements can have whitespace between painted fragments.
function samplePoints(element, window) {
  return [...element.getClientRects()].flatMap((rect) => {
    let left = Math.max(0, rect.left),
      top = Math.max(0, rect.top);
    let right = Math.min(window.innerWidth, rect.right),
      bottom = Math.min(window.innerHeight, rect.bottom);
    if (right <= left || bottom <= top) return [];
    let x = (left + right) / 2,
      y = (top + bottom) / 2;
    let inset = Math.min(1, (right - left) / 2, (bottom - top) / 2);
    return [
      { x, y },
      { x, y: top + inset },
      { x, y: bottom - inset },
      { x: left + inset, y },
      { x: right - inset, y },
    ];
  });
}

export function visiblePoint(element, position) {
  let window = element.ownerDocument.defaultView;
  let points = position ? [position] : samplePoints(element, window);
  return points.find(
    ({ x, y }) =>
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      x >= 0 &&
      y >= 0 &&
      x < window.innerWidth &&
      y < window.innerHeight &&
      receivesPointer(element, x, y),
  );
}
