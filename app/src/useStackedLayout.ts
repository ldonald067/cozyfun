import { useSyncExternalStore } from "react";

/** The width at which styles.css stacks the page in one column. Change both together. */
const stackedQuery = window.matchMedia("(max-width: 860px)");

function subscribe(onChange: () => void) {
  stackedQuery.addEventListener("change", onChange);
  return () => stackedQuery.removeEventListener("change", onChange);
}

/**
 * True while the page is one column. The brush size then belongs under the materials: left in the
 * controls below them, changing it scrolls the board out of sight.
 */
export function useStackedLayout() {
  return useSyncExternalStore(subscribe, () => stackedQuery.matches);
}
