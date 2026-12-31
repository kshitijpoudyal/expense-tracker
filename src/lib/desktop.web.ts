import { useWindowDimensions } from 'react-native';

/** From this width there is room for the side rail and for more than one column. */
const WIDE = 900;
/** A phone held sideways is wide too, but its screen is short. */
const SHORTEST_SCREEN = 600;

/** Whether to show the desktop layout: a wide window on something larger than a phone. */
export function useDesktop() {
  const { width } = useWindowDimensions();
  return width >= WIDE && Math.min(window.screen.width, window.screen.height) >= SHORTEST_SCREEN;
}
