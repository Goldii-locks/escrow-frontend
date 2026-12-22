import { describe, expect, it } from "vitest";
import { getStellarExpertAccountUrl } from "@/app/lib/stellar_expert";

describe("getStellarExpertAccountUrl", () => {
  it("builds account and contract URLs for valid Stellar addresses", () => {
    const account = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
    const contract = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";

    expect(getStellarExpertAccountUrl(account, "testnet")).toBe(
      `https://stellar.expert/explorer/testnet/account/${account}`
    );
    expect(getStellarExpertAccountUrl(contract, "public")).toBe(
      `https://stellar.expert/explorer/public/contract/${contract}`
    );
  });

  it("returns null for invalid addresses", () => {
    expect(getStellarExpertAccountUrl("not-an-address")).toBeNull();
  });
});
