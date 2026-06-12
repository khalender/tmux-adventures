import * as d3 from 'd3';
import { css, Theme, roleColor } from '../../theme/theme';
import { activeWindow, type PaneNode, type SessionState } from '../../model/types';

interface TreeDatum { id: string; role?: string; children?: TreeDatum[]; }

// `path` gives each split node a unique, structurally stable id so the D3
// join keys don't collide when two splits share the same arrangement.
function toDatum(node: PaneNode, path = 'root'): TreeDatum {
  if (node.type === 'leaf') return { id: node.id, role: node.role };
  return { id: path, children: [toDatum(node.a, `${path}/a`), toDatum(node.b, `${path}/b`)] };
}

// Orchard overlay (World 6): tints active-window nodes by entity and adds a
// per-window strip of dots below the tree — green fruit, red insect, mauve
// Joker — so the player can scout the other windows at a glance.
export interface MinimapOverlay {
  fruits: Set<string>;       // pane ids holding fruit
  insects: Set<string>;      // pane ids holding insects
  jokerPaneId: string | null;
  windows: { index: number; active: boolean; fruits: number; insects: number; joker: boolean }[];
}

const DOT_CAP = 9; // dots shown per window row before counts are truncated

// Renders/updates a small pane-tree minimap into an existing <svg> element.
export function renderMinimap(svg: SVGSVGElement, session: SessionState, overlay?: MinimapOverlay): void {
  const rows = overlay?.windows ?? [];
  const W = 160, TREE_H = 110, H = TREE_H + (rows.length ? 8 + rows.length * 12 : 0);
  const root = d3.hierarchy(toDatum(activeWindow(session).root));
  const treeLayout = d3.tree<TreeDatum>().size([W - 20, TREE_H - 30]);
  const laid = treeLayout(root);

  const sel = d3.select(svg).attr('width', W).attr('height', H);
  sel.selectAll('rect.bg').data([0]).join('rect')
    .attr('class', 'bg').attr('width', W).attr('height', H).attr('rx', 6).attr('fill', css(Theme.mantle));

  const g = sel.selectAll('g.tree').data([0]).join('g').attr('class', 'tree').attr('transform', 'translate(10,18)');

  g.selectAll('line.link')
    // key by source->target id so transitions track the right link as the tree grows
    .data(laid.links(), (d: any) => `${d.source.data.id}->${d.target.data.id}`)
    .join('line')
    .attr('class', 'link')
    .transition().duration(250)
    .attr('x1', (d) => d.source.x).attr('y1', (d) => d.source.y)
    .attr('x2', (d) => d.target.x).attr('y2', (d) => d.target.y)
    .attr('stroke', css(Theme.surface1));

  const active = activeWindow(session).activePaneId;
  g.selectAll('circle.node').data(laid.descendants(), (d: any) => d.data.id).join('circle')
    .attr('class', 'node')
    .attr('r', 5)
    .attr('fill', (d) => {
      if (overlay?.fruits.has(d.data.id)) return css(Theme.green);
      if (overlay?.insects.has(d.data.id)) return css(Theme.red);
      return d.data.role ? css(roleColor(d.data.role)) : css(Theme.surface1);
    })
    .attr('stroke', (d) =>
      d.data.id === active ? css(Theme.yellow)
      : overlay && d.data.id === overlay.jokerPaneId ? css(Theme.mauve)
      : 'none')
    .attr('stroke-width', 2)
    .transition().duration(250)
    .attr('cx', (d) => d.x).attr('cy', (d) => d.y);

  // Per-window entity strip (orchard levels): one row per window.
  interface Dot { key: string; x: number; y: number; color: string; }
  const dots: Dot[] = [];
  rows.forEach((w, i) => {
    const y = i * 12 + 4;
    let slot = 0;
    const push = (n: number, color: string, tag: string): void => {
      for (let k = 0; k < Math.min(n, DOT_CAP - slot); k++) dots.push({ key: `${w.index}-${tag}${k}`, x: 26 + slot++ * 10, y, color });
    };
    push(w.fruits, css(Theme.green), 'f');
    push(w.insects, css(Theme.red), 'i');
    if (w.joker) push(1, css(Theme.mauve), 'j');
  });
  const strip = sel.selectAll('g.strip').data([0]).join('g')
    .attr('class', 'strip').attr('transform', `translate(10, ${TREE_H + 2})`);
  strip.selectAll('text.wlabel').data(rows, (d: any) => d.index).join('text')
    .attr('class', 'wlabel')
    .attr('x', 0).attr('y', (_, i) => i * 12 + 8)
    .attr('font-size', 10).attr('font-family', 'monospace')
    .attr('fill', (d) => (d.active ? css(Theme.yellow) : css(Theme.subtext)))
    .text((d) => `${d.index}${d.active ? '*' : ''}`);
  strip.selectAll('circle.dot').data(dots, (d: any) => d.key).join('circle')
    .attr('class', 'dot')
    .attr('r', 3.5)
    .attr('cx', (d) => d.x).attr('cy', (d) => d.y)
    .attr('fill', (d) => d.color);
}
