import { render, screen } from "@testing-library/react";
import AccountManagementClient from "./AccountManagementClient";

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe("AccountManagementClient", () => {
  it("loads the eligible account list without blocking the initial render", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        users: [
          {
            _id: "user-1",
            name: "Member One",
            email: "member@example.com",
            accountType: "staff",
            role: { name: "Member", isFounderRole: false },
          },
        ],
      }),
    });

    render(<AccountManagementClient isFounder={false} />);

    expect(await screen.findByText("member@example.com")).toBeTruthy();
    expect(screen.queryByText("Loading accounts…")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/founder/accounts",
      expect.objectContaining({ cache: "no-store", credentials: "same-origin" }),
    );
  });


  it("aborts the account-list request when the component unmounts", () => {
    let requestSignal: AbortSignal | undefined;
    fetchMock.mockImplementation((_url: string, options?: RequestInit) => {
      requestSignal = options?.signal as AbortSignal | undefined;
      return new Promise(() => {});
    });

    const { unmount } = render(<AccountManagementClient isFounder={false} />);
    unmount();

    expect(requestSignal?.aborted).toBe(true);
  });

  it("shows a recoverable error when the account list cannot be loaded", async () => {
    fetchMock.mockRejectedValue(new Error("Temporary network failure"));

    render(<AccountManagementClient isFounder={false} />);

    expect((await screen.findByRole("status")).textContent).toContain("Temporary network failure");
    expect(screen.queryByText("Loading accounts…")).toBeNull();
  });
});
