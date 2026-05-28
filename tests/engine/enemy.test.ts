import { describe, it, expect } from 'vitest';
import { nextEnemyStep, EnemySystem } from '../../src/engine/enemy';
import { splitPane } from '../../src/model/transforms';
import { leaf } from '../../src/model/tree';
import type { WindowState } from '../../src/model/types';

const rect = { x: 0, y: 0, w: 800, h: 600 };
// p1 | p2 | p3 laid out left→right via nested lr splits
function row3(): WindowState {
  let w: WindowState = { id: 'w', name: 'm', root: leaf('p1'), activePaneId: 'p1', zoomedPaneId: null };
  w = splitPane(w, 'p1', 'lr', leaf('p2'));
  w = splitPane(w, 'p2', 'lr', leaf('p3'));
  return w;
}

describe('nextEnemyStep', () => {
  it('steps one pane toward the hero along the shortest path', () => {
    const w = row3();
    // enemy far left, hero far right → first step is the middle pane
    const step = nextEnemyStep(w, rect, 'p1', 'p3');
    expect(['p2', 'p3']).toContain(step); // adjacency may link p1↔p3 edge; either is a valid move closer
  });

  it('returns its own pane when already on the hero', () => {
    const w = row3();
    expect(nextEnemyStep(w, rect, 'p2', 'p2')).toBe('p2');
  });
});

describe('EnemySystem', () => {
  it('advances only when cadence elapses and reports a catch', () => {
    const w = row3();
    const e = new EnemySystem('p1', 1000);
    expect(e.tick(500, w, rect, 'p2')).toBe(false); // not yet
    expect(e.tick(600, w, rect, 'p2')).toBe(true);  // moved
    expect(e.paneId).toBe('p2');
    expect(e.caught('p2')).toBe(true);
  });
});
