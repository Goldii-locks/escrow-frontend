import { describe, it, expect } from "vitest";
import { formatTokenAmount, getTokenInfo, shortContractId, KNOWN_TOKENS } from "@/app/lib/token_info";

describe("token_info", () => {
  describe("shortContractId", () => {
    it("shortens a contract ID", () => {
      const id = "CTOKEN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
      expect(shortContractId(id)).toBe("CTOKEN…AAAA");
    });

    it("returns short IDs as-is", () => {
      expect(shortContractId("short")).toBe("short");
      expect(shortContractId("123456789012")).toBe("123456789012");
    });
  });

  describe("getTokenInfo", () => {
    it("returns known token info for USDC testnet", () => {
      const info = getTokenInfo("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCNSC");
      expect(info.symbol).toBe("USDC");
      expect(info.decimals).toBe(7);
      expect(info.name).toBe("USD Coin");
    });

    it("returns known token info for USDC mainnet", () => {
      const info = getTokenInfo("CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2B24GW7TVUIY6LKQQVU2HHGCNSC");
      expect(info.symbol).toBe("USDC");
      expect(info.decimals).toBe(7);
    });

    it("returns known token info for EURC", () => {
      const info = getTokenInfo("CCERC1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
      expect(info.symbol).toBe("EURC");
      expect(info.decimals).toBe(6);
    });

    it("returns shortened contract ID for unknown tokens", () => {
      const info = getTokenInfo("CUNKNOWN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
      expect(info.symbol).toBe("CUNKNO…AAAA");
      expect(info.decimals).toBe(7);
      expect(info.name).toBeUndefined();
    });
  });

  describe("formatTokenAmount", () => {
    it("formats USDC amount correctly (7 decimals)", () => {
      // 1500000000 stroops = 150.0000000 USDC (7 decimals)
      const result = formatTokenAmount("1500000000", "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCNSC");
      expect(result).toBe("150 USDC");
    });

    it("formats EURC amount correctly (6 decimals)", () => {
      // 1000000 stroops = 1.000000 EURC (6 decimals)
      const result = formatTokenAmount("1000000", "CCERC1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
      expect(result).toBe("1 EURC");
    });

    it("formats unknown token with shortened contract ID", () => {
      const result = formatTokenAmount("10000000", "CUNKNOWN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
      expect(result).toContain("CUNKNO…AAAA");
    });

    it("formats with grouping", () => {
      const result = formatTokenAmount("1500000000", "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCNSC", {
        grouping: true,
      });
      expect(result).toBe("150 USDC");
    });

    it("formats without grouping", () => {
      const result = formatTokenAmount("1500000000", "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCNSC", {
        grouping: false,
      });
      expect(result).toBe("150 USDC");
    });

    it("formats large amounts with grouping", () => {
      const result = formatTokenAmount("15000000000", "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCNSC");
      expect(result).toBe("1,500 USDC");
    });
  });

  describe("KNOWN_TOKENS", () => {
    it("includes USDC testnet", () => {
      expect(KNOWN_TOKENS["CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCNSC"]).toBeDefined();
    });

    it("includes USDC mainnet", () => {
      expect(KNOWN_TOKENS["CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2B24GW7TVUIY6LKQQVU2HHGCNSC"]).toBeDefined();
    });

    it("includes EURC", () => {
      expect(KNOWN_TOKENS["CCERC1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"]).toBeDefined();
    });

    it("includes yXLM", () => {
      expect(KNOWN_TOKENS["CYXLMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"]).toBeDefined();
    });
  });
});