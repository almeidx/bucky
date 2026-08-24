/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useObjectTablePrefetchScroll } from "./useAppBrowserCoreActions.js";

describe("object table continuation prefetch scroll", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("suppresses trailing and repeated requests for one near-end continuation", async () => {
    vi.useFakeTimers();
    const scrollElement = document.createElement("div");
    setScrollMetrics(scrollElement, { clientHeight: 500, scrollHeight: 1_000, scrollTop: 600 });
    const onPrefetch = vi.fn<() => void>();
    const { result } = renderHook(() =>
      useObjectTablePrefetchScroll({
        onPrefetch,
        prefetchKey: () => "tab-1:page-2",
        scrollElementRef: { current: scrollElement },
      }),
    );

    act(() => {
      result.current();
      result.current();
    });
    await act(() => vi.advanceTimersByTimeAsync(60));

    expect(onPrefetch).toHaveBeenCalledOnce();

    act(() => result.current());
    await act(() => vi.advanceTimersByTimeAsync(60));
    expect(onPrefetch).toHaveBeenCalledOnce();

    setScrollMetrics(scrollElement, { clientHeight: 500, scrollHeight: 1_000, scrollTop: 0 });
    act(() => result.current());
    await act(() => vi.advanceTimersByTimeAsync(60));

    setScrollMetrics(scrollElement, { clientHeight: 500, scrollHeight: 1_000, scrollTop: 600 });
    act(() => result.current());
    await act(() => vi.advanceTimersByTimeAsync(60));

    expect(onPrefetch).toHaveBeenCalledTimes(2);
  });
});

function setScrollMetrics(
  element: HTMLElement,
  metrics: { clientHeight: number; scrollHeight: number; scrollTop: number },
): void {
  Object.defineProperties(element, {
    clientHeight: { configurable: true, value: metrics.clientHeight },
    scrollHeight: { configurable: true, value: metrics.scrollHeight },
    scrollTop: { configurable: true, value: metrics.scrollTop, writable: true },
  });
}
