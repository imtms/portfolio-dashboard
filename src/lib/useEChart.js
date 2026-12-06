import { useCallback, useEffect, useRef } from "react";
import { echarts } from "./echarts";

export function useEChart(enabled, option, handlers) {
  const ref = useRef(null);
  const instanceRef = useRef(null);

  useEffect(() => {
    if (!ref.current || !enabled) return undefined;
    const instance = echarts.init(ref.current);
    instanceRef.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      instance.dispose();
      instanceRef.current = null;
    };
  }, [enabled]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || !enabled) return undefined;
    instance.setOption(option, { notMerge: true });
    if (!handlers) return undefined;
    const entries = Object.entries(handlers);
    entries.forEach(([event, fn]) => instance.on(event, fn));
    return () => entries.forEach(([event, fn]) => instance.off(event, fn));
  }, [option, enabled, handlers]);

  const dispatch = useCallback((action) => {
    instanceRef.current?.dispatchAction(action);
  }, []);

  return { ref, dispatch };
}
