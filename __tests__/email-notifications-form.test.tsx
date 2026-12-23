import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { StrKey } from "@stellar/stellar-sdk";
import EmailNotificationsForm from "@/app/components/EmailNotificationsForm";

const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 3));

function mockResponse(status: number) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({}),
  };
}

describe("EmailNotificationsForm (#1123)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderForm() {
    return render(<EmailNotificationsForm contractId={CONTRACT_ID} />);
  }

  function storedValues(store: Storage): string[] {
    return Array.from({ length: store.length }, (_, i) => store.key(i) ?? "").map(
      (key) => store.getItem(key) ?? ""
    );
  }

  it("posts the documented body with all four types on by default and asks the user to check their email", async () => {
    fetchMock.mockResolvedValue(mockResponse(200));
    renderForm();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "person@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));

    expect(await screen.findByTestId("email-notifications-status")).toHaveTextContent(
      /check your email/i
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toMatch(/\/api\/notifications\/email$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      contract_id: CONTRACT_ID,
      email: "person@example.com",
      event_types: ["delivered", "approved", "disputed", "auto_release_available"],
    });

    // The address is cleared from the form and never reaches browser storage.
    expect(screen.getByLabelText(/email address/i)).toHaveValue("");
    expect(storedValues(localStorage).join(" ")).not.toContain("person@example.com");
    expect(storedValues(sessionStorage).join(" ")).not.toContain("person@example.com");
  });

  it("sends only the checked event types", async () => {
    fetchMock.mockResolvedValue(mockResponse(200));
    renderForm();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "person@example.com" },
    });
    fireEvent.click(screen.getByLabelText(/milestone approved/i));
    fireEvent.click(screen.getByLabelText(/milestone disputed/i));
    fireEvent.click(screen.getByLabelText(/auto-release/i));
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));

    await screen.findByTestId("email-notifications-status");
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body)).event_types).toEqual(["delivered"]);
  });

  it("shows its own plain-words message for a 429 rate-limit response", async () => {
    fetchMock.mockResolvedValue(mockResponse(429));
    renderForm();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "person@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));

    const status = await screen.findByTestId("email-notifications-status");
    expect(status).toHaveTextContent(/too many/i);
    expect(status).not.toHaveTextContent(/aren.t available/i);
  });

  it("shows its own message when email notifications are disabled (503)", async () => {
    fetchMock.mockResolvedValue(mockResponse(503));
    renderForm();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "person@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));

    const status = await screen.findByTestId("email-notifications-status");
    expect(status).toHaveTextContent(/aren.t available/i);
    expect(status).not.toHaveTextContent(/too many/i);
  });

  it("catches an invalid email before any request is made", async () => {
    renderForm();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "not-an-email" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));

    expect(await screen.findByTestId("email-notifications-status")).toHaveTextContent(
      /valid email/i
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses to subscribe with no notification types selected", async () => {
    renderForm();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "person@example.com" },
    });
    for (const label of [
      /milestone delivered/i,
      /milestone approved/i,
      /milestone disputed/i,
      /auto-release/i,
    ]) {
      fireEvent.click(screen.getByLabelText(label));
    }
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));

    expect(await screen.findByTestId("email-notifications-status")).toHaveTextContent(
      /at least one/i
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
