import { describe, expect, it } from "vitest";
import { Networks } from "@stellar/stellar-sdk";
import { computeEscrowAddress, computeEscrowAddressForNetworkId } from "@/app/lib/escrow_address";

// Vector produced by `EscrowFactory::escrow_address` in the contract test env,
// whose network id is 32 zero bytes.
const FACTORY = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4";
const CLIENT = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAK3IM";
const SALT = "07".repeat(32);

describe("computeEscrowAddress", () => {
  it("matches the factory's escrow_address view", () => {
    expect(computeEscrowAddressForNetworkId(FACTORY, CLIENT, SALT, Buffer.alloc(32))).toBe(
      "CCSSMXIXTLLCOO6Y4YOAJVE32GIKTRS2BCO5HILWHJAXLUUG6ETHBXAS"
    );
  });

  it("binds the client into the address", () => {
    const other = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4";
    expect(computeEscrowAddress(FACTORY, other, SALT, Networks.TESTNET)).not.toBe(
      computeEscrowAddress(FACTORY, CLIENT, SALT, Networks.TESTNET)
    );
  });
});
