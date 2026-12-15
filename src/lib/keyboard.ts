"use client";
import { useEffect } from "react";

/**
 * Publishes the on-screen keyboard height as the CSS variable --kb (px) and toggles
 * the `kb-open` class on <html>. Phones only: sheets use it to stay above the keyboard.
 * On desktop --kb is always 0, so nothing moves.
 */
export function useKeyboardInset() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const kb = window.innerWidth <= 640 ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      root.style.setProperty("--kb", `${Math.round(kb)}px`);
      root.classList.toggle("kb-open", kb > 60);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      root.style.removeProperty("--kb");
      root.classList.remove("kb-open");
    };
  }, []);
}
