"use client";
import { useStore } from "@/lib/store";
import { useUi } from "@/lib/ui";
import { CompressI, SearchI, SparkI } from "./icons";

/** The round glass buttons under the cover flow: search, edge light, clear the desk. */
export default function DockButtons() {
  const setPanel = useStore((s) => s.setPanel);
  const light = useUi((u) => u.light);
  const clear = useUi((u) => u.clear);

  return (
    <div className="dock-row">
      <button className="dock-btn" onClick={() => setPanel("search")} aria-label="Поиск" title="Поиск">
        <SearchI size={15} />
      </button>
      <button
        className={`dock-btn${light ? " on" : ""}`}
        onClick={() => useUi.getState().toggleLight()}
        aria-label="Свет по краям"
        title="Свет по краям"
      >
        <SparkI size={15} />
      </button>
      <button
        className={`dock-btn${clear ? " on" : ""}`}
        onClick={() => useUi.getState().toggleClear()}
        aria-label="Убрать всё лишнее"
        title="Убрать всё лишнее"
      >
        <CompressI size={15} />
      </button>
    </div>
  );
}
