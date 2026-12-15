import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import GlobalScrollControls from "./GlobalScrollControls";

jest.mock("next/navigation", () => ({
  usePathname: jest.fn(),
}));

const mockedUsePathname = jest.mocked(usePathname);

function dispatchWindowScroll(scrollY: number) {
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    value: scrollY,
  });
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockedUsePathname.mockReturnValue("/");
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    value: 0,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: 800,
  });
  Object.defineProperty(document.documentElement, "scrollHeight", {
    configurable: true,
    value: 1800,
  });
  Object.defineProperty(window, "scrollTo", {
    configurable: true,
    value: jest.fn(),
  });
});

afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
  document.body.innerHTML = "";
});

describe("GlobalScrollControls", () => {
  it("appears after real window scrolling and hides two seconds after the latest scroll", () => {
    const { container } = render(<GlobalScrollControls />);

    expect(container.querySelector("[data-tgo-global-scroll-controls]")).toBeNull();

    dispatchWindowScroll(120);
    expect(container.querySelector("[data-tgo-global-scroll-controls]")).not.toBeNull();

    act(() => {
      jest.advanceTimersByTime(1500);
    });
    dispatchWindowScroll(180);
    act(() => {
      jest.advanceTimersByTime(1500);
    });
    expect(container.querySelector("[data-tgo-global-scroll-controls]")).not.toBeNull();

    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(container.querySelector("[data-tgo-global-scroll-controls]")).toBeNull();
  });

  it("scrolls the window to both edges", () => {
    render(<GlobalScrollControls />);
    dispatchWindowScroll(120);

    fireEvent.click(screen.getByRole("button", { name: "Back to top" }));
    fireEvent.click(screen.getByRole("button", { name: "Go to bottom" }));

    expect(window.scrollTo).toHaveBeenNthCalledWith(1, {
      top: 0,
      behavior: "smooth",
    });
    expect(window.scrollTo).toHaveBeenNthCalledWith(2, {
      top: 1000,
      behavior: "smooth",
    });
  });

  it("uses the nested scroll container that generated the scroll event", () => {
    const { container } = render(
      <>
        <div data-testid="nested-scroller" />
        <GlobalScrollControls />
      </>,
    );
    const scroller = screen.getByTestId("nested-scroller");
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 900 },
      clientHeight: { configurable: true, value: 300 },
      scrollTo: { configurable: true, value: jest.fn() },
    });

    act(() => {
      scroller.dispatchEvent(new Event("scroll"));
    });

    fireEvent.click(screen.getByRole("button", { name: "Go to bottom" }));
    expect(scroller.scrollTo).toHaveBeenCalledWith({
      top: 600,
      behavior: "smooth",
    });
    expect(container.querySelector("[data-tgo-global-scroll-controls]")).not.toBeNull();
  });

  it("never appears on a dedicated fallback route", () => {
    mockedUsePathname.mockReturnValue("/error");
    const { container } = render(<GlobalScrollControls />);

    dispatchWindowScroll(100);

    expect(container.querySelector("[data-tgo-global-scroll-controls]")).toBeNull();
  });

  it("does not appear inside the public route error boundary", () => {
    const marker = document.createElement("main");
    marker.className = "public-error-state";
    document.body.appendChild(marker);

    const { container } = render(<GlobalScrollControls />);
    dispatchWindowScroll(100);

    expect(container.querySelector("[data-tgo-global-scroll-controls]")).toBeNull();
  });

  it("hides controls if a public route error boundary replaces the page after scrolling", async () => {
    const { container } = render(<GlobalScrollControls />);
    dispatchWindowScroll(100);
    expect(container.querySelector("[data-tgo-global-scroll-controls]")).not.toBeNull();

    const marker = document.createElement("main");
    marker.className = "public-error-state";
    document.body.appendChild(marker);

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.querySelector("[data-tgo-global-scroll-controls]")).toBeNull();
  });
});
