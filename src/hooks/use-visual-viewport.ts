import { useEffect, useState } from "react";

/**
 * The part of the screen the user can actually see. On iOS Safari the keyboard
 * shrinks only the visual viewport and Safari pans it to the focused field, so
 * a plain `fixed inset-0` panel can end up with its header above the visible area.
 */
export function useVisualViewportBox() {
  const read = () => {
    const vv = window.visualViewport;
    if (!vv || vv.scale > 1.01) return { top: 0, height: window.innerHeight };
    return { top: vv.offsetTop, height: vv.height };
  };
  const [box, setBox] = useState(read);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setBox((prev) => {
      const next = read();
      return prev.top === next.top && prev.height === next.height ? prev : next;
    });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return box;
}
