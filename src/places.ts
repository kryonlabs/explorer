import * as core from "./interaction.c";
import { homeDirectory, userFolder, RECENT } from "./store";
const state = core.placeState(homeDirectory, userFolder, RECENT);
export const PLACES = state.places;
export const sidebarPlaces = state.sidebar;
export const visiblePlaces = state.visible;
export function togglePlace(index: number): void {
  core.togglePlace(state, index);
}
export function placeIcon(path: string): string {
  return core.placeIcon(state, path);
}
