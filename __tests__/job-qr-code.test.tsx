// @vitest-environment jsdom
/**
 * JobQrCode (#1119): the generated matrix is decoded back to the encoded
 * text by a small reader below (unmask each candidate pattern, walk the
 * data modules, parse the segments) and cross-checked by re-encoding — the
 * repo has no QR decoder dependency, and adding one just for this test
 * would dwarf the component. The reader covers versions 1–6 at ECC M,
 * which is the single-block range the short fixed strings here land in;
 * the long job URL is covered structurally (finder patterns, size).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import JobQrCode from "@/app/components/JobQrCode";
import { buildJobQrModules, qrModulesToSvgPath, type QrModules } from "@/app/lib/jobQrCode";

const JOB_URL =
  "https://milestonepay.app/job?c=CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const ALPHANUMERIC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

const MASK_FNS: Array<(row: number, col: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

const ALIGNMENT_CENTERS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
};

/** Marks every non-data (function) module for versions 1–6. */
function functionMap(version: number, size: number): boolean[][] {
  const map = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const mark = (r0: number, r1: number, c0: number, c1: number) => {
    for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) map[r][c] = true;
  };
  for (let i = 0; i < size; i += 1) {
    map[6][i] = true;
    map[i][6] = true;
  }
  mark(0, 8, 0, 8); // top-left finder + separators + format info
  mark(0, 8, size - 8, size - 1); // top-right finder + format copy
  mark(size - 8, size - 1, 0, 8); // bottom-left finder + format copy + dark module
  const centers = ALIGNMENT_CENTERS[version] ?? [];
  const first = centers[0];
  const last = centers[centers.length - 1];
  for (const r of centers) {
    for (const c of centers) {
      if (
        (r === first && c === first) ||
        (r === first && c === last) ||
        (r === last && c === first)
      )
        continue;
      mark(r - 2, r + 2, c - 2, c + 2);
    }
  }
  return map;
}

/** Reads the data-module bit stream for one candidate mask pattern. */
function extractBits(modules: QrModules, mask: number): number[] {
  const { size, data } = modules;
  const version = (size - 17) / 4;
  const func = functionMap(version, size);
  const applies = MASK_FNS[mask];
  const bits: number[] = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      const row = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j += 1) {
        const col = right - j;
        if (!func[row][col]) {
          bits.push(data[row * size + col] ^ (applies(row, col) ? 1 : 0));
        }
      }
    }
    upward = !upward;
  }
  return bits;
}

/** Parses the segment stream; throws on anything malformed for this mask. */
function parseSegments(bits: number[]): string {
  let pos = 0;
  const read = (count: number): number => {
    if (pos + count > bits.length) throw new Error("ran out of bits");
    let value = 0;
    for (let i = 0; i < count; i += 1) value = (value << 1) | bits[pos++];
    return value;
  };
  let out = "";
  for (;;) {
    const mode = read(4);
    if (mode === 0) break;
    if (mode === 1) {
      let count = read(10);
      while (count >= 3) {
        out += String(read(10)).padStart(3, "0");
        count -= 3;
      }
      if (count === 2) out += String(read(7)).padStart(2, "0");
      else if (count === 1) out += String(read(4));
    } else if (mode === 2) {
      let count = read(9);
      while (count >= 2) {
        const pair = read(11);
        out += ALPHANUMERIC[Math.floor(pair / 45)] + ALPHANUMERIC[pair % 45];
        count -= 2;
      }
      if (count === 1) out += ALPHANUMERIC[read(6)];
    } else if (mode === 4) {
      const count = read(8);
      const bytes = new Uint8Array(count);
      for (let i = 0; i < count; i += 1) bytes[i] = read(8);
      out += new TextDecoder().decode(bytes);
    } else {
      throw new Error(`unsupported mode ${mode}`);
    }
  }
  return out;
}

/**
 * Decodes a matrix by trying each mask pattern; a candidate only counts
 * when re-encoding its text reproduces the exact input matrix.
 */
function decodeQrText(modules: QrModules): string {
  for (let mask = 0; mask < 8; mask += 1) {
    let text: string;
    try {
      text = parseSegments(extractBits(modules, mask));
    } catch {
      continue;
    }
    if (!text) continue;
    const reencoded = buildJobQrModules(text);
    if (
      reencoded.size === modules.size &&
      reencoded.data.every((bit, i) => bit === modules.data[i])
    ) {
      return text;
    }
  }
  throw new Error("no mask pattern decoded to the original matrix");
}

describe("buildJobQrModules (#1119)", () => {
  it("decodes back to the encoded text", () => {
    expect(decodeQrText(buildJobQrModules("HELLO WORLD"))).toBe("HELLO WORLD");
    expect(decodeQrText(buildJobQrModules("https://x.co"))).toBe("https://x.co");
  });

  it("builds a well-formed symbol for a full job URL", () => {
    const modules = buildJobQrModules(JOB_URL);
    const { size, data } = modules;
    expect((size - 17) % 4).toBe(0);
    expect(size).toBeGreaterThan(21);
    expect(data).toHaveLength(size * size);
    const at = (row: number, col: number) => data[row * size + col];
    // Finder patterns: dark border and centre at three corners, light separators.
    for (const [row, col] of [
      [0, 0],
      [0, size - 7],
      [size - 7, 0],
    ]) {
      expect(at(row, col)).toBe(1);
      expect(at(row + 3, col + 3)).toBe(1);
      expect(at(row, col + 6)).toBe(1);
      expect(at(row + 6, col)).toBe(1);
    }
    expect(at(7, 0)).toBe(0);
    expect(at(0, 7)).toBe(0);
    // Timing patterns alternate along row/column 6.
    expect(at(6, 8)).toBe(1);
    expect(at(6, 9)).toBe(0);
  });

  it("rejects empty text", () => {
    expect(() => buildJobQrModules("")).toThrow();
  });

  it("draws one SVG segment per dark module", () => {
    const modules = buildJobQrModules(JOB_URL);
    const dark = modules.data.reduce((sum, bit) => sum + bit, 0);
    const path = qrModulesToSvgPath(modules);
    expect(path.split("M").filter(Boolean)).toHaveLength(dark);
    expect(path.startsWith("M4 4h1v1h-1z")).toBe(true);
  });
});

describe("JobQrCode component (#1119)", () => {
  it("renders the code with the URL as its text alternative and a PNG download", async () => {
    render(<JobQrCode url={JOB_URL} />);

    const svg = await screen.findByTestId("job-qr-svg");
    expect(svg).toHaveAttribute("aria-label", `QR code for ${JOB_URL}`);

    const link = screen.getByRole("link", { name: JOB_URL });
    expect(link).toHaveAttribute("href", JOB_URL);

    const download = screen.getByTestId("job-qr-download");
    expect(download).toBeEnabled();
    // jsdom has no canvas implementation; clicking must not throw.
    fireEvent.click(download);
    expect(screen.getByTestId("job-qr-code")).toBeInTheDocument();
  });

  it("shows a failure message (and still the URL text) for an empty URL", async () => {
    render(<JobQrCode url="" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't create a QR code");
    expect(screen.getByTestId("job-qr-download")).toBeDisabled();
  });
});
