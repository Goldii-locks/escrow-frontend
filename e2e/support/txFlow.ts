import type { Page } from "@playwright/test";
import {
  Account,
  Address,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import type { MockRoute } from "./mockApi";

/** A `{ type, value }` contract argument exactly as the app posts it to build-tx. */
export type WireArg = { type: string; value: unknown };

/** One `POST /api/jobs/build-tx` request the app made. */
export interface BuildCall {
  contractId: string;
  method: string;
  args: WireArg[];
  sourceAddress: string;
}

export interface TxFlow {
  /** Routes for `mockApi`: build-tx and submit. */
  routes: MockRoute[];
  /** Every build-tx request, in order. */
  builds: BuildCall[];
  /** Signed envelopes the app submitted, in order. */
  submits: string[];
  /** The most recent build-tx request. */
  lastBuild(): BuildCall | undefined;
}

const INTEGER_NATIVE: Record<string, string> = {
  u32: "u32",
  i32: "i32",
  u64: "u64",
  i64: "i64",
  u128: "u128",
  i128: "i128",
  u256: "u256",
  i256: "i256",
};

/** Converts a wire argument into the ScVal the backend would put in the transaction. */
export function argToScVal(arg: WireArg): xdr.ScVal {
  const { type, value } = arg;
  if (type in INTEGER_NATIVE) {
    return nativeToScVal(BigInt(String(value)), { type: INTEGER_NATIVE[type] as never });
  }
  switch (type) {
    case "address":
      return new Address(String(value)).toScVal();
    case "bool":
      return xdr.ScVal.scvBool(value === true || value === "true");
    case "string":
      return xdr.ScVal.scvString(String(value));
    case "symbol":
      return xdr.ScVal.scvSymbol(String(value));
    case "bytes":
      return xdr.ScVal.scvBytes(Buffer.from(String(value), "hex"));
    case "vec":
      return xdr.ScVal.scvVec((value as WireArg[]).map(argToScVal));
    case "enum":
      return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(String(value))]);
    case "struct": {
      const entries = Object.entries(value as Record<string, WireArg>).map(
        ([name, field]) =>
          new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val: argToScVal(field) })
      );
      return xdr.ScVal.scvMap(entries);
    }
    default:
      throw new Error(`txFlow: unsupported argument type "${type}"`);
  }
}

/** Builds the unsigned Soroban invocation the real backend would return. */
export function buildInvokeXdr(call: BuildCall): string {
  return new TransactionBuilder(new Account(call.sourceAddress, "1"), {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: call.contractId,
        function: call.method,
        args: call.args.map(argToScVal),
      })
    )
    .setTimeout(300)
    .build()
    .toXDR();
}

/** A hash-shaped string the submit mock returns. */
const TX_HASH = "ab".repeat(32);

/**
 * Answers the transaction round-trip the app performs for every contract
 * action: `POST /api/jobs/build-tx` returns a real unsigned invocation (so the
 * app's own prepared-transaction check passes and the wallet mock can sign it),
 * `POST /api/jobs/submit` acknowledges the signed envelope, and the Soroban RPC
 * `getTransaction` poll reports SUCCESS. No production code is stubbed.
 *
 * Pass `txFlow.routes` to `mockApi`. Call this after `mockApi` so the RPC route
 * takes precedence over its catch-all for off-site requests.
 */
export async function mockTxFlow(page: Page): Promise<TxFlow> {
  const flow = createTxFlow();
  await mockRpc(page, flow);
  return flow;
}

/** The recorded build/submit routes, without the RPC route. */
export function createTxFlow(): TxFlow {
  const flow: TxFlow = {
    routes: [],
    builds: [],
    submits: [],
    lastBuild: () => flow.builds[flow.builds.length - 1],
  };

  flow.routes.push(
    {
      method: "POST",
      path: "/api/jobs/build-tx",
      respond: (request) => {
        const call = JSON.parse(request.postData() ?? "{}") as BuildCall;
        flow.builds.push(call);
        return { json: { success: true, data: { xdr: buildInvokeXdr(call) } } };
      },
    },
    {
      method: "POST",
      path: "/api/jobs/submit",
      respond: (request) => {
        const body = JSON.parse(request.postData() ?? "{}") as { signedXdr?: string };
        flow.submits.push(body.signedXdr ?? "");
        return { json: { success: true, data: { hash: TX_HASH, status: "PENDING" } } };
      },
    }
  );

  return flow;
}

/**
 * Answers the Soroban RPC `getTransaction` poll with SUCCESS. Register it
 * after `mockApi` so it wins over that helper's off-site catch-all.
 */
export async function mockRpc(page: Page, flow: TxFlow): Promise<void> {
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "POST, OPTIONS",
  };
  await page.route("https://soroban-testnet.stellar.org/**", async (route) => {
    // The page is cross-origin to the RPC host, so answer the preflight too.
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: cors });
    }
    const body = JSON.parse(route.request().postData() ?? "{}") as { id?: number; method?: string };
    if (body.method !== "getTransaction") {
      return route.fulfill({
        headers: cors,
        json: { jsonrpc: "2.0", id: body.id ?? 1, error: { code: -32601, message: "unmocked" } },
      });
    }
    return route.fulfill({
      headers: cors,
      json: {
        jsonrpc: "2.0",
        id: body.id ?? 1,
        result: {
          status: "SUCCESS",
          latestLedger: 2000,
          latestLedgerCloseTime: "1765700000",
          oldestLedger: 1,
          oldestLedgerCloseTime: "1765000000",
          ledger: 1999,
          createdAt: "1765699990",
          applicationOrder: 1,
          feeBump: false,
          envelopeXdr: flow.submits[flow.submits.length - 1] ?? "",
          resultXdr: successResultXdr(),
          resultMetaXdr: emptyMetaXdr(),
        },
      },
    });
  });
}

function successResultXdr(): string {
  return new xdr.TransactionResult({
    feeCharged: xdr.Int64.fromString("100"),
    result: xdr.TransactionResultResult.txSuccess([]),
    ext: xdr.TransactionResultExt.fromXDR(Buffer.alloc(4)),
  }).toXDR("base64");
}

function emptyMetaXdr(): string {
  return xdr.TransactionMeta.fromXDR(
    Buffer.concat([Buffer.from([0, 0, 0, 3]), Buffer.alloc(4 * 5)]).toString("base64"),
    "base64"
  ).toXDR("base64");
}

/** Deterministic valid addresses for fixtures. */
export function contractAddress(seed: number): string {
  return StrKey.encodeContract(Buffer.alloc(32, seed));
}

export function accountAddress(seed: number): string {
  return StrKey.encodeEd25519PublicKey(Buffer.alloc(32, seed));
}
