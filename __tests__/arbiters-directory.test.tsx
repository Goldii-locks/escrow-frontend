// @vitest-environment jsdom
/**
 * Arbiter directory (#1109): pages through `GET /api/arbiters` with the API
 * cursor, stubbing `fetch` with the fixtures under
 * `__tests__/fixtures/backend/` (no backend needed to merge).
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ArbitersPage from "@/app/(app)/arbiters/page";
import { ToastProvider } from "@/app/context/ToastContext";
import { formatLastActive, parseArbitersResponse } from "@/app/lib/arbiters";
import page1 from "@/__tests__/fixtures/backend/arbiters-page1.json";
import page2 from "@/__tests__/fixtures/backend/arbiters-page2.json";
import empty from "@/__tests__/fixtures/backend/arbiters-empty.json";

vi.mock("@/app/components/Navbar", () => ({
  default: () => <div data-testid="navbar" />,
}));

const fetchMock = vi.fn();

function jsonResponse(body: unknown, ok = true, status = ok ? 200 : 500) {
  return {
    ok,
    status,
    headers: { get: () => null },
    json: async () => body,
  } as unknown as Response;
}

function renderPage() {
  return render(
    <ToastProvider>
      <ArbitersPage />
    </ToastProvider>
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("arbiter directory page (#1109)", () => {
  it("lists arbiters in API order and loads further pages by cursor", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(page1)).mockResolvedValueOnce(jsonResponse(page2));
    renderPage();

    const rows = await screen.findAllByTestId("arbiter-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(
      `${page1.data.arbiters[0].address.slice(0, 4)}…${page1.data.arbiters[0].address.slice(-4)}`
    );
    expect(rows[0]).toHaveTextContent("Disputes resolved");
    expect(rows[0]).toHaveTextContent("9");
    expect(screen.getAllByRole("button", { name: "Copy arbiter address" })).toHaveLength(2);

    const firstUrl = String(fetchMock.mock.calls[0][0]);
    expect(decodeURIComponent(firstUrl)).toContain("/api/arbiters?limit=20");

    fireEvent.click(screen.getByTestId("arbiters-load-more"));
    await waitFor(() => expect(screen.getAllByTestId("arbiter-row")).toHaveLength(3));

    const secondUrl = String(fetchMock.mock.calls[1][0]);
    expect(decodeURIComponent(secondUrl)).toContain("cursor=cursor-page-2");
    expect(screen.queryByTestId("arbiters-load-more")).not.toBeInTheDocument();
  });

  it("shows an empty state when the API returns no arbiters", async () => {
    fetchMock.mockResolvedValue(jsonResponse(empty));
    renderPage();
    expect(await screen.findByText("No arbiters yet")).toBeInTheDocument();
    expect(screen.queryByTestId("arbiter-row")).not.toBeInTheDocument();
  });

  it("shows an error and retries", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ success: false, error: "boom" }, false, 500))
      .mockResolvedValueOnce(jsonResponse(page1));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load arbiters.");
    fireEvent.click(screen.getByTestId("arbiters-retry"));
    await waitFor(() => expect(screen.getAllByTestId("arbiter-row")).toHaveLength(2));
  });

  it("shows the loading state while the first page loads", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status")).toHaveTextContent("Loading arbiters…");
  });
});

describe("parseArbitersResponse (#1109)", () => {
  it("parses the proposed envelope and cursor", () => {
    const parsed = parseArbitersResponse(page1);
    expect(parsed.nextCursor).toBe("cursor-page-2");
    expect(parsed.arbiters[0]).toMatchObject({
      jobs: 12,
      disputesRaised: 3,
      disputesResolved: 9,
      splits: 2,
      lastActiveAt: 1765700000,
    });
  });

  it("throws on the failure envelope and tolerates a missing endpoint shape", () => {
    expect(() => parseArbitersResponse({ success: false, error: "nope" })).toThrow("nope");
    expect(parseArbitersResponse({ success: true, data: {} }).arbiters).toEqual([]);
    expect(formatLastActive(null)).toBe("Unknown");
    expect(formatLastActive(1765700000, 1765700000 * 1000 + 3600_000)).toBe("1h ago");
  });
});
