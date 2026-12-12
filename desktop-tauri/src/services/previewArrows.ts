const flow = /([←→⇒⇐⟶⟵↔⇔])([^\S\r\n]+)([^\s←→⇒⇐⟶⟵↔⇔]{1,32})(?=\s|$|[←→⇒⇐⟶⟵↔⇔])/gu;
const trailing = /([←→⇒⇐⟶⟵↔⇔])([^\S\r\n]+)$/u;

/** A sequence of Latin commands/menu names is one LTR run inside RTL prose. */
function isolateTechnicalFlow(start: Element): void {
  if (start.closest('.mdpersia-technical-flow,pre,svg,math,.mermaid')) return;
  const steps: { arrow: Node; label: Element }[] = [];
  let cursor = start;
  while (true) {
    const arrow = cursor.nextSibling;
    const label = arrow?.nextSibling;
    if (arrow?.nodeType !== Node.TEXT_NODE || !/^\s+[←→⇒⇐⟶⟵↔⇔]\s+$/u.test(arrow.textContent ?? '') ||
        label?.nodeType !== Node.ELEMENT_NODE || !(label as Element).matches('.mdpersia-latin,.mdpersia-latin-tail')) break;
    cursor = label as Element;
    steps.push({ arrow, label: cursor });
  }
  if (steps.length < 2) return;
  const doc = start.ownerDocument;
  const sequence = doc.createElement('bdi');
  sequence.className = 'mdpersia-technical-flow';
  sequence.dir = 'ltr';
  start.replaceWith(sequence);
  sequence.append(start);
  for (const { arrow, label } of steps) {
    const step = doc.createElement('span');
    step.className = 'mdpersia-technical-step';
    step.append(arrow, label);
    sequence.append(step);
  }
}

/** Keep a prose arrow next to its target while preserving the original copied characters. */
export function preparePreviewArrows(doc: Document): void {
  const root = doc.querySelector('.markdown-body');
  const view = doc.defaultView;
  if (!root || !view) return;
  for (const start of root.querySelectorAll('.mdpersia-latin')) isolateTechnicalFlow(start);
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const candidates: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (/[←→⇒⇐⟶⟵↔⇔]/u.test((node as Text).data)) candidates.push(node as Text);
  }
  for (const node of candidates) {
    const parent = node.parentElement;
    if (!parent || parent.closest('pre,code,svg,.mermaid,.math,math,a,style,script,.mdpersia-latin,.mdpersia-flow,.mdpersia-technical-flow')) continue;
    const paragraph = parent.closest('p,li,td,th,dt,dd,blockquote,h1,h2,h3,h4,h5,h6');
    if (!paragraph) continue;
    const direction = view.getComputedStyle(parent.closest('[dir]') ?? paragraph).direction;
    const makeGroup = (glyph: string, gap: string) => {
      const group = doc.createElement('span');
      group.className = 'mdpersia-flow';
      group.dir = direction;
      const arrow = doc.createElement('span');
      arrow.className = /[↔⇔]/u.test(glyph) ? 'mdpersia-flow-arrow' : 'mdpersia-flow-arrow mdpersia-flow-directional';
      arrow.textContent = glyph;
      group.append(arrow, gap);
      return group;
    };
    const content = doc.createDocumentFragment();
    let offset = 0;
    for (const match of node.data.matchAll(flow)) {
      content.append(node.data.slice(offset, match.index));
      const group = makeGroup(match[1], match[2]);
      group.append(match[3]);
      content.append(group);
      offset = match.index + match[0].length;
    }
    const remainder = node.data.slice(offset);
    const tail = remainder.match(trailing);
    const next = node.nextSibling;
    if (tail && next?.nodeType === Node.ELEMENT_NODE && (next as Element).matches('code,strong,em,bdi,.mdpersia-latin-tail') &&
        (next.textContent?.trim().length ?? 0) <= 32) {
      content.append(remainder.slice(0, tail.index));
      const group = makeGroup(tail[1], tail[2]);
      group.append(next);
      content.append(group);
    } else {
      if (!offset) continue;
      content.append(remainder);
    }
    node.replaceWith(content);
  }
}
