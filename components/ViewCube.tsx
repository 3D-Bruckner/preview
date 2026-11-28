"use client";
import { useState, type Ref } from "react";
import { useCopy } from "@/components/CopyProvider";
import { CELLS, cellDirection, FACES, type FaceName, type Vec } from "@/components/viewer/cube";

const SIZE = 70;
const EDGE = 14;

/**
 * The view cube over the 3D view: it turns with the camera (the view sets `cubeRef`'s transform, cube.ts), and a click looks from what was
 * clicked: a face's middle straight at that side, an edge or a corner from between its sides. Each side's middle is a button named by
 * the side, for the keyboard and screen readers; the edges and corners are for the pointer only (the arrow keys on the view turn it too).
 */
export function ViewCube({ cubeRef, disabled, onPick }: { cubeRef: Ref<HTMLDivElement>; disabled: boolean; onPick: (dir: Vec) => void }) {
  const t = useCopy().customer.view;
  const [focused, setFocused] = useState<FaceName | null>(null);
  return (
    <div
      role="group"
      aria-label={t.label}
      title={t.cube}
      data-view-cube
      className={`pointer-events-auto relative flex flex-col items-center ${disabled ? "opacity-50" : ""}`}
      style={{ width: SIZE + 24 }}
    >
      <div
        className="grid place-items-center rounded-md has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
        style={{ width: SIZE + 24, height: SIZE + 24 }}
      >
        <div ref={cubeRef} className="relative" style={{ width: SIZE, height: SIZE, transformStyle: "preserve-3d" }}>
          {FACES.map((face) => (
            <div
              key={face.name}
              data-face={face.name}
              className="absolute inset-0 grid rounded-[3px] border border-line bg-paper text-ink"
              style={{
                transform: `${face.css} translateZ(${SIZE / 2}px)`,
                backfaceVisibility: "hidden",
                gridTemplateColumns: `${EDGE}px 1fr ${EDGE}px`,
                gridTemplateRows: `${EDGE}px 1fr ${EDGE}px`,
              }}
            >
              {CELLS.map(([col, row]) => {
                const middle = col === 0 && row === 0;
                const pick = () => onPick(cellDirection(face, col, row));
                return middle ? (
                  <button
                    key="middle"
                    type="button"
                    disabled={disabled}
                    title={t.from(t.faces[face.name])}
                    onClick={pick}
                    onFocus={(e) => setFocused(e.currentTarget.matches(":focus-visible") ? face.name : null)}
                    onBlur={() => setFocused(null)}
                    className="flex min-w-0 items-center justify-center overflow-hidden text-[11px] leading-none font-semibold select-none hover:bg-accent/20 focus-visible:bg-accent/20 focus-visible:outline-none"
                  >
                    {t.faces[face.name]}
                  </button>
                ) : (
                  // For the pointer only, so not a control: the keyboard turns the view with the arrow keys, a screen reader has the sides.
                  <span
                    key={`${col},${row}`}
                    aria-hidden="true"
                    onClick={disabled ? undefined : pick}
                    className={disabled ? "" : "cursor-pointer hover:bg-accent/30"}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {/* Where the keyboard is on the cube: a side turned away can't show its own focus. */}
      <span aria-hidden="true" className={`rounded-md bg-ink px-2 py-0.5 text-xs text-paper ${focused ? "" : "invisible"}`}>
        {focused ? t.faces[focused] : " "}
      </span>
    </div>
  );
}
