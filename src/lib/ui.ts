import { create } from "zustand";

/** Small view switches that only the stage cares about (reference player's round buttons). */
type Ui = {
  /** "clear the desk": everything but the wallpaper and the player fades away */
  clear: boolean;
  /** edge light on / off */
  light: boolean;
  toggleClear: () => void;
  toggleLight: () => void;
};

export const useUi = create<Ui>((set) => ({
  clear: false,
  light: true,
  toggleClear: () => set((s) => ({ clear: !s.clear })),
  toggleLight: () => set((s) => ({ light: !s.light })),
}));
