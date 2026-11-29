import { useState, useEffect, useCallback, useRef } from "react";

export function useChartDimensions(
  containerRef: React.RefObject<HTMLDivElement | null>
) {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const rafId = useRef<number>(0);

  const updateDimensions = useCallback(() => {
    if (rafId.current) cancelAnimationFrame(rafId.current);
    rafId.current = requestAnimationFrame(() => {
      if (containerRef.current) {
        const width = containerRef.current.clientWidth;
        // 0.6 of the width, but never taller than most of the screen (a
        // phone on its side), within 250 to 500
        const height = Math.max(
          Math.min(width * 0.6, 500, window.innerHeight * 0.75),
          250
        );
        setDimensions((prev) => {
          if (prev.width === width && prev.height === height) return prev;
          return { width, height };
        });
      }
    });
  }, [containerRef]);

  useEffect(() => {
    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    // The height also follows the window's, which the container doesn't see
    window.addEventListener("resize", updateDimensions);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateDimensions);
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, [containerRef, updateDimensions]);

  return dimensions;
}
