import type { Page } from "@playwright/test";
import { flowRoutes, type FlowJob } from "../fixtures/flow";
import { mockApi, type MockApi, type MockRoute } from "./mockApi";
import { mockWallet, type MockWallet } from "./mockWallet";
import { createTxFlow, mockRpc, type TxFlow } from "./txFlow";

export interface Flow {
  wallet: MockWallet;
  tx: TxFlow;
  api: MockApi;
}

/**
 * Connects the mock wallet, serves `jobs` from fixtures and answers the whole
 * build → sign → submit → confirm round-trip. `extra` routes are added to the
 * job routes.
 */
export async function startFlow(
  page: Page,
  jobs: FlowJob[],
  extra: MockRoute[] = []
): Promise<Flow> {
  const wallet = await mockWallet(page);
  const tx = createTxFlow();
  const api = await mockApi(page, [...flowRoutes(jobs), ...extra, ...tx.routes]);
  await mockRpc(page, tx);
  return { wallet, tx, api };
}
