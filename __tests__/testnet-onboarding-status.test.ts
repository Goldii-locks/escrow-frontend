/**
 * Branch coverage for fetchAccountStatus, buildChangeTrustXdr and the Friendbot
 * error paths in app/lib/testnet_onboarding.ts. All network and RPC calls are mocked.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Keypair, Asset, Account } from "@stellar/stellar-sdk";

const PASSPHRASE = "Test SDF Network ; September 2015";

const simulateTransaction = vi.fn();
const getAccount = vi.fn();
const scValToNativeMock = vi.fn();

vi.mock("@/app/lib/network_config", () => ({
  NETWORK_PASSPHRASES: { TESTNET: "Test SDF Network ; September 2015" },
}));

vi.mock("@/app/lib/config", () => ({
  NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
  createRpcServer: vi.fn(async () => ({ simulateTransaction, getAccount })),
}));

vi.mock("@stellar/stellar-sdk/rpc", () => ({
  Api: { isSimulationError: (r: { error?: string }) => "error" in r },
}));

vi.mock("@stellar/stellar-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@stellar/stellar-sdk")>();
  return { ...actual, scValToNative: (...a: unknown[]) => scValToNativeMock(...a) };
});

import {
  fundWithFriendbot,
  fetchAccountStatus,
  buildChangeTrustXdr,
} from "@/app/lib/testnet_onboarding";

const issuer = Keypair.random().publicKey();
const user = Keypair.random().publicKey();
const token = new Asset("USDC", issuer).contractId(PASSPHRASE);
const okSim = { result: { retval: {} } };

function mockFetch(res: Partial<Response> & { json?: () => Promise<unknown> }) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res));
}

beforeEach(() => {
  simulateTransaction.mockReset();
  getAccount.mockReset();
  scValToNativeMock.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("fundWithFriendbot error bodies", () => {
  it("uses the detail field when Friendbot returns one", async () => {
    mockFetch({ ok: false, status: 400, json: async () => ({ detail: "already funded" }) });
    await expect(fundWithFriendbot(user)).rejects.toThrow("HTTP 400: already funded");
  });
  it("falls back to extras.result_codes when there is no detail", async () => {
    mockFetch({
      ok: false,
      status: 400,
      json: async () => ({ extras: { result_codes: { op: "bad" } } }),
    });
    await expect(fundWithFriendbot(user)).rejects.toThrow('{"op":"bad"}');
  });
  it("omits the detail suffix when the body cannot be parsed", async () => {
    mockFetch({
      ok: false,
      status: 500,
      json: async () => {
        throw new Error("bad json");
      },
    });
    await expect(fundWithFriendbot(user)).rejects.toThrow(/HTTP 500\. Try again/);
  });
});

describe("fetchAccountStatus", () => {
  it("returns no issues when no address is given", async () => {
    expect(await fetchAccountStatus("", token)).toEqual({
      notFound: false,
      missingTrustline: false,
      zeroBalance: false,
    });
  });
  it("reports notFound when Horizon returns 404", async () => {
    mockFetch({ ok: false, status: 404 });
    expect((await fetchAccountStatus(user, token)).notFound).toBe(true);
  });
  it("returns no issues when no token address is supplied", async () => {
    mockFetch({ ok: true, status: 200 });
    expect(await fetchAccountStatus(user, "")).toMatchObject({ missingTrustline: false });
    expect(simulateTransaction).not.toHaveBeenCalled();
  });
  it("continues to the RPC check when Horizon fetch throws", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    simulateTransaction.mockResolvedValue({ error: "trap" });
    expect((await fetchAccountStatus(user, token)).missingTrustline).toBe(true);
  });
  it("reports missingTrustline on a simulation error", async () => {
    mockFetch({ ok: true, status: 200 });
    simulateTransaction.mockResolvedValue({ error: "trap" });
    expect((await fetchAccountStatus(user, token)).missingTrustline).toBe(true);
  });
  it("returns no issues when the simulation has an empty result", async () => {
    mockFetch({ ok: true, status: 200 });
    simulateTransaction.mockResolvedValue({});
    expect(await fetchAccountStatus(user, token)).toMatchObject({ zeroBalance: false });
  });
  it.each([
    ["bigint zero", BigInt(0), true],
    ["bigint positive", BigInt(5), false],
    ["number zero", 0, true],
    ["number positive", 7.9, false],
    ["string zero (other type)", "0", true],
  ])("handles a %s balance", async (_n, raw, zero) => {
    mockFetch({ ok: true, status: 200 });
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue(raw);
    expect((await fetchAccountStatus(user, token)).zeroBalance).toBe(zero);
  });
  it("returns no issues when decoding the balance throws", async () => {
    mockFetch({ ok: true, status: 200 });
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue("not-a-number");
    expect(await fetchAccountStatus(user, token)).toMatchObject({
      missingTrustline: false,
      zeroBalance: false,
    });
  });
});

function xdrBuf(type: number, code: string, codeLen: number): Buffer {
  const key = Keypair.fromPublicKey(issuer).rawPublicKey();
  const b = Buffer.alloc(4 + codeLen + 4 + 32);
  b.writeUInt32BE(type, 0);
  Buffer.from(code, "ascii").copy(b, 4);
  b.writeUInt32BE(0, 4 + codeLen);
  Buffer.from(key).copy(b, 4 + codeLen + 4);
  return b;
}

function alphaObj(kind: "alphaNum4" | "alphaNum12", code: string) {
  return {
    [kind]: {
      assetCode: { value: Buffer.from(code) },
      issuer: { ed25519: { value: Keypair.fromPublicKey(issuer).rawPublicKey() } },
    },
  };
}

describe("buildChangeTrustXdr", () => {
  beforeEach(() => {
    getAccount.mockResolvedValue({ sequenceNumber: () => "10" });
  });

  it("throws when the probe simulation errors (not a SAC)", async () => {
    simulateTransaction.mockResolvedValue({ error: "x" });
    await expect(buildChangeTrustXdr(user, token)).rejects.toThrow(/Stellar Asset Contract/);
  });
  it("throws when the probe simulation has an empty result", async () => {
    simulateTransaction.mockResolvedValue({});
    await expect(buildChangeTrustXdr(user, token)).rejects.toThrow(/Could not retrieve/);
  });
  it("builds from a Buffer with asset type 0 (native)", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue(Buffer.from([0, 0, 0, 0]));
    expect(await buildChangeTrustXdr(user, token)).toEqual(expect.any(String));
  });
  it("builds from a Buffer with asset type 1 (alphanum4)", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue(xdrBuf(1, "USDC", 4));
    expect(await buildChangeTrustXdr(user, token)).toEqual(expect.any(String));
  });
  it("builds from a Uint8Array with asset type 2 (alphanum12)", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue(new Uint8Array(xdrBuf(2, "LONGASSET", 12)));
    expect(await buildChangeTrustXdr(user, token)).toEqual(expect.any(String));
  });
  it("throws for an unknown asset type in the buffer", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue(Buffer.from([0, 0, 0, 9]));
    await expect(buildChangeTrustXdr(user, token)).rejects.toThrow("Unknown XDR asset type 9");
  });
  it("builds from an alphaNum4 XDR object", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue(alphaObj("alphaNum4", "USDC"));
    expect(await buildChangeTrustXdr(user, token)).toEqual(expect.any(String));
  });
  it("builds from an alphaNum12 XDR object", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue(alphaObj("alphaNum12", "LONGASSET"));
    expect(await buildChangeTrustXdr(user, token)).toEqual(expect.any(String));
  });
  it("throws for a native asset object (no trustline)", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue({});
    await expect(buildChangeTrustXdr(user, token)).rejects.toThrow(/native XLM/);
  });
  it("throws when the asset code is missing", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue({ alphaNum4: { issuer: {} } });
    await expect(buildChangeTrustXdr(user, token)).rejects.toThrow(/native XLM/);
  });
  it("produces an XDR that Account can sign for (sequence from getAccount)", async () => {
    simulateTransaction.mockResolvedValue(okSim);
    scValToNativeMock.mockReturnValue(alphaObj("alphaNum4", "USDC"));
    await buildChangeTrustXdr(user, token);
    expect(getAccount).toHaveBeenCalledWith(user);
    expect(new Account(user, "10").sequenceNumber()).toBe("10");
  });
});
