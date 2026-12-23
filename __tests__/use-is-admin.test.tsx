import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchAdminAddress } from "@/app/lib/admin";
import { useIsAdmin } from "@/app/hooks/useIsAdmin";

vi.mock("@/app/lib/admin", () => ({
  fetchAdminAddress: vi.fn(),
}));

const fetchAdminAddressMock = vi.mocked(fetchAdminAddress);
const ADMIN = "G" + "A".repeat(55);
const OTHER = "G" + "B".repeat(55);

describe("useIsAdmin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports lookup failures as error and allows retry", async () => {
    fetchAdminAddressMock.mockResolvedValueOnce(null).mockResolvedValueOnce(ADMIN);
    const { result } = renderHook(() => useIsAdmin(ADMIN));

    await waitFor(() => expect(result.current.status).toBe("error"));

    act(() => result.current.retry());
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("admin"));
    expect(fetchAdminAddressMock).toHaveBeenCalledTimes(2);
  });

  it("clears the previous wallet's admin status while the new address is checked", async () => {
    let resolveSecondLookup!: (value: string | null) => void;
    const secondLookup = new Promise<string | null>((resolve) => {
      resolveSecondLookup = resolve;
    });
    fetchAdminAddressMock.mockResolvedValueOnce(ADMIN).mockReturnValueOnce(secondLookup);

    const { result, rerender } = renderHook(({ address }) => useIsAdmin(address), {
      initialProps: { address: ADMIN as string | null },
    });
    await waitFor(() => expect(result.current.status).toBe("admin"));

    rerender({ address: OTHER });
    expect(result.current.status).toBe("loading");

    await act(async () => {
      resolveSecondLookup(ADMIN);
      await secondLookup;
    });
    await waitFor(() => expect(result.current.status).toBe("not-admin"));
  });
});
