import { GripVertical } from "lucide-react";
import { useSongStore } from "@/store/song";

const EDGE = 90;

/** Grip that drags a section onto another section to reorder. Scrolls the page near the screen edges. */
export function SectionDragHandle({ sectionId }: { sectionId: string }) {
  return (
    <button
      type="button"
      aria-label="Drag to reorder section"
      title="Drag to reorder section"
      className="inline-flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-[color:var(--ink-soft)] active:cursor-grabbing"
      onPointerDown={(e) => {
        e.preventDefault();
        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        let target: HTMLElement | null = null;
        let y = e.clientY;
        let x = e.clientX;
        let raf = 0;
        const mark = (el: HTMLElement | null) => {
          target?.removeAttribute("data-drop-target");
          target = el;
          target?.setAttribute("data-drop-target", "");
        };
        const probe = () => {
          const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-section-id]") ?? null;
          mark(hit && hit.dataset.sectionId !== sectionId ? hit : null);
        };
        const tick = () => {
          const h = window.innerHeight;
          if (y < EDGE) window.scrollBy(0, -Math.ceil((EDGE - y) / 6));
          else if (y > h - EDGE) window.scrollBy(0, Math.ceil((y - (h - EDGE)) / 6));
          probe();
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        const move = (ev: PointerEvent) => { x = ev.clientX; y = ev.clientY; };
        const up = () => {
          cancelAnimationFrame(raf);
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", up);
          handle.removeEventListener("pointercancel", up);
          const toId = (target as HTMLElement | null)?.dataset.sectionId;
          mark(null);
          if (!toId) return;
          const to = useSongStore.getState().sections.findIndex((s) => s.id === toId);
          if (to >= 0) useSongStore.getState().reorderSection(sectionId, to);
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", up);
        handle.addEventListener("pointercancel", up);
      }}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
}
