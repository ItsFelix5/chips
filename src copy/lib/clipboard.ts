import type { Gate, Wire } from './types';
import { uid } from './uid';

export type Clipboard = {gates: Gate[]; wires: Wire[]; inputOverrides: Map<string, 0 | 1 | null>} | null;

export let clipboard: Clipboard = null;

export function setClipboard(data: Clipboard) {
  clipboard = data;
}

export function pasteClipboard(opts?: {lastPointer?: {x:number,y:number}, svgEl?: SVGSVGElement | null}): {newGates: Gate[], newWires: Wire[], oldToNew: Map<string,string>} | null {
  if (!clipboard) return null;
  const oldToNew = new Map<string, string>();
  const newGates: Gate[] = [];
  // compute bbox
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const g of clipboard.gates) {
    minX = Math.min(minX, g.x);
    minY = Math.min(minY, g.y);
    maxX = Math.max(maxX, g.x);
    maxY = Math.max(maxY, g.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let pasteCenterX = cx + 20;
  let pasteCenterY = cy + 20;
  if (opts && opts.lastPointer && opts.svgEl) {
    pasteCenterX = opts.lastPointer.x;
    pasteCenterY = opts.lastPointer.y;
  }
  for (const g of clipboard.gates) {
    const nid = uid('g_');
    oldToNew.set(g.id, nid);
    const relX = g.x - cx;
    const relY = g.y - cy;
    newGates.push({id: nid, type: g.type, x: pasteCenterX + relX, y: pasteCenterY + relY});
  }
  const newWires: Wire[] = [];
  for (const w of clipboard.wires) {
    const fromNew = oldToNew.get(w.from.gateId);
    const toNew = oldToNew.get(w.to.gateId);
    if (!fromNew || !toNew) continue;
    newWires.push({id: uid('w_'), from: {gateId: fromNew, port: w.from.port}, to: {gateId: toNew, port: w.to.port}});
  }
  return {newGates, newWires, oldToNew};
}
