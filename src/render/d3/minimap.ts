import * as d3 from 'd3';
import { css, Mocha, roleColor } from '../../theme/catppuccin';
import { activeWindow, type PaneNode, type SessionState } from '../../model/types';

interface TreeDatum { id: string; role?: string; children?: TreeDatum[]; }

// `path` gives each split node a unique, structurally stable id so the D3
// join keys don't collide when two splits share the same arrangement.
function toDatum(node: PaneNode, path = 'root'): TreeDatum {
  if (node.type === 'leaf') return { id: node.id, role: node.role };
  return { id: path, children: [toDatum(node.a, `${path}/a`), toDatum(node.b, `${path}/b`)] };
}

// Renders/updates a small pane-tree minimap into an existing <svg> element.
export function renderMinimap(svg: SVGSVGElement, session: SessionState): void {
  const W = 160, H = 110;
  const root = d3.hierarchy(toDatum(activeWindow(session).root));
  const treeLayout = d3.tree<TreeDatum>().size([W - 20, H - 30]);
  const laid = treeLayout(root);

  const sel = d3.select(svg).attr('width', W).attr('height', H);
  sel.selectAll('rect.bg').data([0]).join('rect')
    .attr('class', 'bg').attr('width', W).attr('height', H).attr('rx', 6).attr('fill', css(Mocha.mantle));

  const g = sel.selectAll('g.tree').data([0]).join('g').attr('class', 'tree').attr('transform', 'translate(10,18)');

  g.selectAll('line.link')
    // key by source->target id so transitions track the right link as the tree grows
    .data(laid.links(), (d: any) => `${d.source.data.id}->${d.target.data.id}`)
    .join('line')
    .attr('class', 'link')
    .transition().duration(250)
    .attr('x1', (d) => d.source.x).attr('y1', (d) => d.source.y)
    .attr('x2', (d) => d.target.x).attr('y2', (d) => d.target.y)
    .attr('stroke', css(Mocha.surface1));

  const active = activeWindow(session).activePaneId;
  g.selectAll('circle.node').data(laid.descendants(), (d: any) => d.data.id).join('circle')
    .attr('class', 'node')
    .attr('r', 5)
    .attr('fill', (d) => d.data.role ? css(roleColor(d.data.role)) : css(Mocha.surface1))
    .attr('stroke', (d) => (d.data.id === active ? css(Mocha.yellow) : 'none'))
    .attr('stroke-width', 2)
    .transition().duration(250)
    .attr('cx', (d) => d.x).attr('cy', (d) => d.y);
}
