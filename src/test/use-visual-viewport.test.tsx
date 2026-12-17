import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useVisualViewportBox } from "@/hooks/use-visual-viewport";

function fakeViewport(init: { height: number; offsetTop: number; scale: number }) {
  const listeners: Record<string, () => void> = {};
  const vv = {
    ...init,
    addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; },
    removeEventListener: () => {},
  };
  Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
  return { vv, fire: (type: string) => listeners[type]() };
}

describe("useVisualViewportBox", () => {
  afterEach(() => Object.defineProperty(window, "visualViewport", { value: undefined, configurable: true }));

  it("follows the visible area when the keyboard opens and Safari pans the page", () => {
    const { vv, fire } = fakeViewport({ height: 667, offsetTop: 0, scale: 1 });
    const { result } = renderHook(() => useVisualViewportBox());
    expect(result.current).toEqual({ top: 0, height: 667 });
    act(() => { vv.height = 330; vv.offsetTop = 90; fire("resize"); });
    expect(result.current).toEqual({ top: 90, height: 330 });
  });

  it("ignores the visual viewport while pinch-zoomed", () => {
    fakeViewport({ height: 300, offsetTop: 40, scale: 2 });
    const { result } = renderHook(() => useVisualViewportBox());
    expect(result.current).toEqual({ top: 0, height: window.innerHeight });
  });
});
