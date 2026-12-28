/**
 * Which way the last navigation went, so a new screen can slide in from the right (forward)
 * or the left (back), like an app. 'pop' is the browser's back/forward: Android's back button,
 * or the iPhone's edge swipe, which already animates on its own.
 */
type Direction = 'forward' | 'back' | 'pop';

let direction: Direction = 'forward';
let reset: number | undefined;

function set(next: Direction) {
  direction = next;
  window.clearTimeout(reset);
  // A navigation that mounts no new screen must not leave the next one sliding the wrong way.
  reset = window.setTimeout(() => { direction = 'forward'; }, 1000);
}

if (typeof window !== 'undefined') window.addEventListener('popstate', () => set('pop'));

/** Call from an in-app Back link (a push to the parent screen). */
export const markBack = () => set('back');

export function takeDirection(): Direction {
  const d = direction;
  direction = 'forward';
  return d;
}
