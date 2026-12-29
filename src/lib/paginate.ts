export type Measured = {
  height: number;
  keepWithNext?: boolean;
  startOnNewPage?: boolean;
};

/**
 * Splits blocks into pages and returns the block indexes of each page.
 * Blocks chained by keepWithNext move together, unless the chain is taller than a page.
 * A single block taller than a page gets a page of its own.
 * The first page can have less room, when a header takes part of it. It then stays empty if
 * nothing fits.
 */
export function paginate(
  blocks: Measured[],
  pageHeight: number,
  firstPageHeight = pageHeight,
): number[][] {
  const pages: number[][] = [];
  let page: number[] = [];
  let used = 0;

  const breakPage = () => {
    const isShortFirst = pages.length === 0 && firstPageHeight < pageHeight;
    if (page.length > 0 || isShortFirst) pages.push(page);
    page = [];
    used = 0;
  };

  const room = () => (pages.length === 0 ? firstPageHeight : pageHeight);

  for (let start = 0; start < blocks.length; ) {
    let end = start;
    while (
      blocks[end].keepWithNext &&
      end + 1 < blocks.length &&
      !blocks[end + 1].startOnNewPage
    ) {
      end++;
    }

    const group = blocks.slice(start, end + 1);
    const groupHeight = group.reduce((sum, block) => sum + block.height, 0);
    if (blocks[start].startOnNewPage || used + groupHeight > room()) breakPage();

    group.forEach((block, offset) => {
      if (used + block.height > room()) breakPage();
      page.push(start + offset);
      used += block.height;
    });
    start = end + 1;
  }

  if (page.length > 0) pages.push(page);
  return pages;
}
