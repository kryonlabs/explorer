import { navigationState } from "./interaction.c";
const state = navigationState();
export const split = state.split;
export const activePane = state.activePane;
export const middleWindow = state.middleWindow;
export const splitRatio = state.splitRatio;
export const treeVisible = state.treeVisible;
