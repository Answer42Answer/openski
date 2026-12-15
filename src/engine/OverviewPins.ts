import { Vector3, type PerspectiveCamera } from 'three';
import type { ResortData, TrailData } from '../types';
import type { TerrainField } from './TerrainField';

export interface ScreenPin {
  id: string;
  name: string;
  sub?: string;
  trail?: TrailData;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

// Screen-space labels are evaluated only when the overview camera or selection changes.
export function overviewPins(data: ResortData, selected: TrailData | null, camera: PerspectiveCamera,
  terrain: TerrainField, w: number, h: number): ScreenPin[] {
  const small = h <= 500 || (w <= 940 && globalThis.navigator?.maxTouchPoints > 0);
  const limit = small ? 8 : Math.min(19, Math.max(9, Math.floor(w*h/69000)));
  const tags: ScreenPin[] = [];
  const occupied: {x:number; y:number; r:number}[] = [];
  const point = new Vector3();
  const eye = camera.position;
  const left = small ? 10 : 343;
  const top = small ? 91 : 111;
  const floor = h - (small ? 63 : 91);
  function place(id: string, name: string, pos: number[], sub?: string, trail?: TrailData) {
    const [px, py, pz] = pos;
    point.set(px, py + 3, pz).project(camera);
    if (Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return false;
    const x = Math.round(w * (1 + point.x) / 2), y = Math.round(h * (1 - point.y) / 2);
    if (x < left || x > w-8 || y < top || y > floor) return false;
    // Keep station names and pistes on the near face of each ridge.
    for (let j=1; j<24; j++) {
      const t = j/24;
      if (terrain.getBaseHeight(px+(eye.x-px)*t, pz+(eye.z-pz)*t) > py+8+(eye.y-py)*t) return false;
    }
    const r = Math.ceil((30 + name.replace(/[^\x00-\x7F]/g,'xx').length*7 + (sub ? 44 : 0))/2);
    for (const [dx,dy] of [[0,-28],[0,28],[r,-30],[-r,-30],[r,30],[-r,30]]) {
      const cx=x+dx, cy=y+dy;
      if (cx-r < left || cx+r > w-9 || cy < top+13 || cy > floor-13) continue;
      if (!small && cx+r > w-207 && cy < 320) continue;
      if (occupied.some(q => Math.abs(q.x-cx)<q.r+r+4 && Math.abs(q.y-cy)<34)) continue;
      if (tags.some((p,i) => (Math.abs(p.x-cx)<r+4 && Math.abs(p.y-cy)<18) ||
          (Math.abs(p.x+p.dx-x)<occupied[i].r+4 && Math.abs(p.y+p.dy-y)<18) ||
          Math.hypot(p.x-x,p.y-y)<12)) continue;
      occupied.push({x:cx,y:cy,r});
      tags.push({id,name,sub,trail,x,y,dx,dy});
      return true;
    }
    return false;
  }
  function route(t: TrailData) {
    for (const f of [.4,.64,.2,.82,.08,.95]) {
      if (place('run-'+t.id,t.name,t.points[Math.floor((t.points.length-1)*f)],undefined,t)) return;
    }
  }
  if (selected) route(selected);
  const landmarkBudget = small ? 2 : 4;
  const places = [...data.landmarks].sort((a,b)=>Number(a.kind==='hotel')-Number(b.kind==='hotel'));
  for (const lm of places) {
    if (tags.length >= landmarkBudget + 1) break;
    if (lm.kind === 'hotel' && tags.some(p => p.id.startsWith('poi-') && /酒店|饭店|Club ?Med/.test(p.name))) continue;
    place('poi-'+lm.id,lm.name,lm.pos,small || lm.kind==='city' || lm.name.includes('m)') ? '' : lm.elev+'m');
  }
  // Every resort has surveyed lift endpoints, including those without named buildings.
  const lifts = data.lifts.filter(l=>l.type!=='magic_carpet' && l.pylons.length>1);
  const stationLimit = tags.length + (small ? 2 : 3);
  for (const end of [true,false,true]) {
    for (const lift of lifts) {
      const id = 'stop-'+lift.id+(end?'-top':'-base');
      if (tags.length >= stationLimit || tags.some(t=>t.id===id)) continue;
      const pos = lift.pylons[end ? lift.pylons.length-1 : 0];
      const label = lift.name.replace(/（[A-Z]）/g,'').replace(/\s*\(.*\)/g,'');
      if (place(id,label+(end?'上站':'下站'),pos,small?'':(end?lift.topElevation:lift.baseElevation)+'m')) break;
    }
  }
  const runs = data.trails.filter(t=>t.id!==selected?.id);
  const score = (t:TrailData) => (t.name.startsWith('未命名') ? 0 : 10000) + t.length;
  for (const t of runs.sort((a,b)=>score(b)-score(a))) {
    if (tags.length>=limit) break;
    route(t);
  }
  return tags;
}
