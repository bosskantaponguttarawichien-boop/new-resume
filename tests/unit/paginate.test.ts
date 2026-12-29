import { describe, expect, it } from "vitest";
import { paginate } from "../../src/lib/paginate";

const b = (height: number, extra = {}) => ({ height, ...extra });
const heading = (height: number) => b(height, { keepWithNext: true });

describe("paginate", () => {
  it("returns no pages without blocks", () => {
    expect(paginate([], 100)).toEqual([]);
  });

  it("fills a page exactly before starting the next", () => {
    expect(paginate([b(50), b(50), b(1)], 100)).toEqual([[0, 1], [2]]);
  });

  it("moves a chain of headings along with the block after it", () => {
    expect(paginate([b(70), heading(10), heading(10), b(20)], 100)).toEqual([[0], [1, 2, 3]]);
  });

  it("starts a new page when asked, without a blank first page", () => {
    const start = { startOnNewPage: true };
    expect(paginate([b(10, start), b(10, start)], 100)).toEqual([[0], [1]]);
  });

  it("starts a new page even right after a heading", () => {
    expect(paginate([heading(10), b(10, { startOnNewPage: true })], 100)).toEqual([[0], [1]]);
  });

  it("gives a block taller than a page its own page and loses nothing", () => {
    expect(paginate([b(10), b(150), b(10)], 100)).toEqual([[0], [1], [2]]);
  });

  it("splits a chain that is taller than a page", () => {
    expect(paginate([heading(60), heading(60), b(20)], 100)).toEqual([[0], [1, 2]]);
  });

  it("accepts a heading as the last block", () => {
    expect(paginate([b(95), heading(10)], 100)).toEqual([[0], [1]]);
  });

  it("fills a shorter first page, and leaves it empty when nothing fits", () => {
    expect(paginate([b(40), b(40), b(60)], 100, 50)).toEqual([[0], [1, 2]]);
    expect(paginate([heading(10), b(60)], 100, 50)).toEqual([[], [0, 1]]);
  });
});
