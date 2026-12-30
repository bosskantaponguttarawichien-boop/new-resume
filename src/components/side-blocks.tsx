import type { Block } from "@/lib/blocks";
import { splitList } from "@/lib/theme-content";
import { BlockView, Rich } from "./resume-blocks";

/** Skills read as a short list under their label in the narrow column. */
export function SideBlocks({
  blocks,
  listed,
  onPage,
}: {
  blocks: Block[];
  listed: boolean;
  onPage: boolean;
}) {
  return blocks.map((block, i) => {
    if (block.kind !== "bullet") return <BlockView key={block.id} block={block} first={onPage && i === 0} />;
    if (!listed) {
      return (
        <p key={block.id} data-block={block.id} className="dense">
          {block.label && <strong><span data-form-field="หมวด">{block.label}</span>: </strong>}
          <span data-form-field="ทักษะ / รายละเอียด"><Rich text={block.text} /></span>
        </p>
      );
    }
    const items = splitList(block.text);
    return (
      <div key={block.id} data-block={block.id} className="skill">
        {block.label && <h3 data-form-field="หมวด">{block.label}</h3>}
        {items ? (
          <ul data-form-field="ทักษะ / รายละเอียด">
            {items.map((item, n) => (
              <li key={n}>{item}</li>
            ))}
          </ul>
        ) : (
          <p data-form-field="ทักษะ / รายละเอียด">
            <Rich text={block.text} />
          </p>
        )}
      </div>
    );
  });
}
