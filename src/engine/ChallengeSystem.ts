import * as THREE from 'three';
import { samplePisteSide } from './PisteEdges';
import type { TrailData } from '../types';
import type { TerrainField } from './TerrainField';

export type ChallengeId = string;
export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold';

export interface ChallengeDef {
  id: ChallengeId;
  title: string;
  trailName: string;
  mode: 'time' | 'score' | 'speed' | 'jump';
  desc: string;
  goldTarget: number;
  silverTarget: number;
  bronzeTarget: number;
}

export interface ChallengeStatus {
  active: boolean;
  id: ChallengeId | null;
  title: string;
  mode: 'time' | 'score' | 'speed' | 'jump';
  elapsedSec: number;
  gatesPassed: number;
  gatesTotal: number;
  runScore: number;
  peakSpeedKmh: number;
  jumpDistM: number;
  finished: boolean;
  medal: MedalTier;
  bestLabel: string;
}

export const JIANGJUNSHAN_CHALLENGES: ChallengeDef[] = [
  {
    id: 'k95_olympic_jump',
    title: '将军山跳台 · K95 奥运飞跃赛',
    trailName: '将军山跳台 K95',
    mode: 'jump',
    desc: '32m 高塔助滑起跳，冲击 K95 构造线与百米飞跃',
    goldTarget: 98,
    silverTarget: 90,
    bronzeTarget: 78,
  },
  {
    id: 'jinguang_slalom',
    title: '金光大道 · 落日大回转',
    trailName: '金光大道',
    mode: 'time',
    desc: '穿越 12 道 FIS 红蓝旗门竞速完赛',
    goldTarget: 88,
    silverTarget: 108,
    bronzeTarget: 132,
  },
  {
    id: 'park_slopestyle',
    title: '心流 PARK · 坡面障碍赛',
    trailName: '心流PARK (东线)',
    mode: 'score',
    desc: '单趟跳台与铁杆连招冲刺高分',
    goldTarget: 9000,
    silverTarget: 5500,
    bronzeTarget: 2800,
  },
  {
    id: 'foguang_speed',
    title: '佛光道 · 38° 极速速降',
    trailName: '佛光道',
    mode: 'speed',
    desc: '穿越速降门并挑战最高时速',
    goldTarget: 96,
    silverTarget: 84,
    bronzeTarget: 72,
  },
];

export const CHALLENGES = JIANGJUNSHAN_CHALLENGES;

/** Dynamically generates authentic, trail-calibrated FIS Slalom, Downhill Speed & Freestyle Challenges for ANY ski resort! */
export function buildChallengesForResort(resortId: string, shortName: string, trails: TrailData[]): ChallengeDef[] {
  if (resortId === 'jiangjunshan' || trails.some((t) => t.name === '将军山跳台 K95')) {
    return JIANGJUNSHAN_CHALLENGES;
  }
  if (trails.length === 0) return [];

  const mainCruiser =
    trails.find((t) => t.featured && (t.difficulty === 'intermediate' || t.difficulty === 'easy')) || trails[0];
  const steepRun =
    [...trails].sort((a, b) => b.maxSlope - a.maxSlope || b.verticalDrop - a.verticalDrop)[0] || trails[0];
  const parkRun =
    trails.find((t) => t.name.includes('公园') || t.name.includes('PARK') || t.name.includes('U型')) ||
    trails[Math.min(1, trails.length - 1)];

  const estGoldSec = Math.max(45, Math.round(mainCruiser.length / 24));
  const estTopSpeed = Math.min(112, Math.max(78, Math.round(64 + steepRun.maxSlope * 1.05)));

  const list: ChallengeDef[] = [
    {
      id: `${resortId}_slalom`,
      title: `${mainCruiser.name} · 全景大回转`,
      trailName: mainCruiser.name,
      mode: 'time',
      desc: `${shortName}王牌雪道 12 道 FIS 旗门计时挑战`,
      goldTarget: estGoldSec,
      silverTarget: Math.round(estGoldSec * 1.24),
      bronzeTarget: Math.round(estGoldSec * 1.52),
    },
    {
      id: `${resortId}_speed`,
      title: `${steepRun.name} · ${Math.round(steepRun.maxSlope)}° 巅峰速降`,
      trailName: steepRun.name,
      mode: 'speed',
      desc: `挑战${shortName}最大陡坡极速冲刺纪录`,
      goldTarget: estTopSpeed,
      silverTarget: estTopSpeed - 12,
      bronzeTarget: estTopSpeed - 24,
    },
    {
      id: `${resortId}_slopestyle`,
      title: `${parkRun.name} · 自由式技巧赛`,
      trailName: parkRun.name,
      mode: 'score',
      desc: '跳台抓板、空翻与连续刻滑高分挑战',
      goldTarget: 8500,
      silverTarget: 5000,
      bronzeTarget: 2500,
    },
  ];
  return list;
}

interface GateNode {
  x: number;
  y: number;
  z: number;
  fx: number;
  fz: number;
  width: number;
  passed: boolean;
  isFinish: boolean;
  group: THREE.Group;
  bannerMat: THREE.MeshStandardMaterial;
}

const STORAGE_KEY = 'jiangjunshan_challenge_records_v1';

export class ChallengeSystem {
  public group = new THREE.Group();
  private gates: GateNode[] = [];
  private activeDef: ChallengeDef | null = null;
  private activeTrail: TrailData | null = null;
  private elapsedSec = 0;
  private startScore = 0;
  private runScore = 0;
  private peakSpeedKmh = 0;
  private jumpDistM = 0;
  private nextGateIdx = 0;
  private finished = false;
  private medal: MedalTier = 'none';
  private records: Record<string, number> = {};

  constructor(private terrain: TerrainField) {
    this.group.visible = false;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) this.records = JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
  }

  public getBestLabel(def: ChallengeDef): string {
    const val = this.records[def.id];
    if (val === undefined) return '未挑战';
    if (def.mode === 'time') return `${val.toFixed(1)}S`;
    if (def.mode === 'score') return `${Math.round(val).toLocaleString()} PTS`;
    if (def.mode === 'jump') return `${val.toFixed(1)}M`;
    return `${Math.round(val)} KM/H`;
  }

  public getBestMedal(def: ChallengeDef): MedalTier {
    const val = this.records[def.id];
    if (val === undefined) return 'none';
    if (def.mode === 'time') {
      if (val <= def.goldTarget) return 'gold';
      if (val <= def.silverTarget) return 'silver';
      if (val <= def.bronzeTarget) return 'bronze';
      return 'none';
    }
    if (val >= def.goldTarget) return 'gold';
    if (val >= def.silverTarget) return 'silver';
    if (val >= def.bronzeTarget) return 'bronze';
    return 'none';
  }

  public stop(): void {
    this.activeDef = null;
    this.activeTrail = null;
    this.finished = false;
    this.clearGates();
    this.group.visible = false;
  }

  private clearGates(): void {
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
    }
    this.gates = [];
  }

  private defs: ChallengeDef[] = JIANGJUNSHAN_CHALLENGES;

  public setDefinitions(defs: ChallengeDef[]): void {
    this.defs = defs;
  }

  public getDefinitions(): ChallengeDef[] {
    return this.defs;
  }

  public start(id: ChallengeId, trails: TrailData[], currentTotalScore: number): TrailData | null {
    const def = this.defs.find((c) => c.id === id) || JIANGJUNSHAN_CHALLENGES.find((c) => c.id === id);
    if (!def) return null;
    const trail = trails.find((t) => t.name === def.trailName);
    if (!trail || trail.points.length < 6) return null;

    this.clearGates();
    this.activeDef = def;
    this.activeTrail = trail;
    this.elapsedSec = 0;
    this.startScore = currentTotalScore;
    this.runScore = 0;
    this.peakSpeedKmh = 0;
    this.jumpDistM = 0;
    this.nextGateIdx = 0;
    this.finished = false;
    this.medal = 'none';
    this.group.visible = def.mode !== 'jump';

    if (def.mode === 'jump') {
      return trail;
    }

    const curve = new THREE.CatmullRomCurve3(trail.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const gateCount = def.mode === 'time' ? 12 : def.mode === 'score' ? 6 : 8;
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.09, 3.4, 8);
    const finPoleGeo = new THREE.CylinderGeometry(0.16, 0.18, 5.2, 8);

    for (let i = 0; i < gateCount; i++) {
      const isFinish = i === gateCount - 1;
      const t = isFinish ? 0.90 : 0.05 + (i / (gateCount - 1)) * 0.83;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const fLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
      const fx = tan.x / fLen;
      const fz = tan.z / fLen;
      const rx = -fz;
      const rz = fx;

      // Slalom alternating weave inside safe PisteEdges corridor
      const weaveSide = (i % 2 === 0 ? 1 : -1) as -1 | 1;
      const edgeHalf = samplePisteSide(this.terrain.pisteEdges, trail, t, weaveSide);
      const weave =
        def.mode === 'time' && !isFinish ? weaveSide * Math.min(7.5, Math.max(2.2, edgeHalf * 0.42)) : 0;
      const gx = pt.x + rx * weave;
      const gz = pt.z + rz * weave;
      const gy = this.terrain.getHeight(gx, gz);
      const gateW = isFinish ? 14.0 : def.mode === 'time' ? 11.0 : 14.0;

      const gGrp = new THREE.Group();
      gGrp.position.set(gx, gy, gz);
      gGrp.rotation.y = Math.atan2(fx, fz);

      const isRed = i % 2 === 0;
      const poleColor = isFinish ? 0xf8fafc : isRed ? 0xe63b2e : 0x1e80e0;
      const poleMat = new THREE.MeshStandardMaterial({ color: poleColor, roughness: 0.35 });
      const bannerMat = new THREE.MeshStandardMaterial({
        color: isFinish ? 0xe63b2e : poleColor,
        emissive: new THREE.Color(isFinish ? 0xe63b2e : poleColor),
        emissiveIntensity: 0.35,
        roughness: 0.4,
        side: THREE.DoubleSide,
      });

      const halfW = gateW * 0.5;
      const pL = new THREE.Mesh(isFinish ? finPoleGeo : poleGeo, poleMat);
      pL.position.set(-halfW, isFinish ? 2.5 : 1.65, 0);
      const pR = new THREE.Mesh(isFinish ? finPoleGeo : poleGeo, poleMat);
      pR.position.set(halfW, isFinish ? 2.5 : 1.65, 0);
      gGrp.add(pL, pR);

      if (isFinish) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.6, 0.95, 0.35), bannerMat);
        bar.position.set(0, 4.9, 0);
        gGrp.add(bar);
      } else {
        // Authentic FIS Giant Slalom twin-pole gate panels (left & right vinyl flags with white stripe)
        const pL2 = new THREE.Mesh(poleGeo, poleMat);
        pL2.position.set(-halfW - 1.15, 1.65, 0);
        const pR2 = new THREE.Mesh(poleGeo, poleMat);
        pR2.position.set(halfW + 1.15, 1.65, 0);
        const flagL = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.78), bannerMat);
        flagL.position.set(-halfW - 0.575, 2.65, 0);
        const flagR = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.78), bannerMat);
        flagR.position.set(halfW + 0.575, 2.65, 0);
        gGrp.add(pL2, pR2, flagL, flagR);
      }

      this.group.add(gGrp);
      this.gates.push({
        x: gx,
        y: gy,
        z: gz,
        fx,
        fz,
        width: gateW,
        passed: false,
        isFinish,
        group: gGrp,
        bannerMat,
      });
    }

    return trail;
  }

  public update(
    dt: number,
    riderPos: THREE.Vector3,
    speedKmh: number,
    totalScore: number,
    onGatePass?: (isFinish: boolean) => void,
    landedJumpDistM = 0
  ): ChallengeStatus | null {
    if (!this.activeDef) return null;

    if (!this.finished) {
      this.elapsedSec += dt;
      this.runScore = Math.max(0, totalScore - this.startScore);
      if (speedKmh > this.peakSpeedKmh) this.peakSpeedKmh = speedKmh;

      if (this.activeDef.mode === 'jump' && landedJumpDistM > 5) {
        this.jumpDistM = landedJumpDistM;
        this.finished = true;
        const prev = this.records[this.activeDef.id];
        if (prev === undefined || landedJumpDistM > prev) {
          this.records[this.activeDef.id] = landedJumpDistM;
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
          } catch {
            // ignore
          }
        }
        this.medal =
          landedJumpDistM >= this.activeDef.goldTarget
            ? 'gold'
            : landedJumpDistM >= this.activeDef.silverTarget
              ? 'silver'
              : landedJumpDistM >= this.activeDef.bronzeTarget
                ? 'bronze'
                : 'none';
        onGatePass?.(true);
      }

      // Check upcoming gates sequentially (allow skipping missed gate if rider passes well beyond it)
      for (let i = this.nextGateIdx; i < Math.min(this.gates.length, this.nextGateIdx + 2); i++) {
        const g = this.gates[i];
        if (g.passed) continue;
        const dx = riderPos.x - g.x;
        const dz = riderPos.z - g.z;
        const along = dx * g.fx + dz * g.fz;
        const lat = Math.abs(-dx * g.fz + dz * g.fx);

        if (along > -2.0 && along < 8.5 && lat < g.width * 0.62) {
          g.passed = true;
          g.bannerMat.color.setHex(0x22c55e);
          g.bannerMat.emissive.setHex(0x22c55e);
          g.bannerMat.emissiveIntensity = 0.7;
          this.nextGateIdx = i + 1;
          onGatePass?.(g.isFinish);

          if (g.isFinish) {
            this.completeChallenge();
          }
          break;
        } else if (along > 16.0 && !g.isFinish) {
          // Missed slalom gate: apply +1.5s time penalty & advance target
          g.passed = true;
          if (this.activeDef.mode === 'time') this.elapsedSec += 1.5;
          g.bannerMat.color.setHex(0x64748b);
          g.bannerMat.emissiveIntensity = 0.05;
          this.nextGateIdx = i + 1;
        }
      }
    }

    return this.getStatus();
  }

  private completeChallenge(): void {
    if (!this.activeDef) return;
    this.finished = true;
    const def = this.activeDef;
    const metric = def.mode === 'time' ? this.elapsedSec : def.mode === 'score' ? this.runScore : this.peakSpeedKmh;

    const prev = this.records[def.id];
    const improved = prev === undefined || (def.mode === 'time' ? metric < prev : metric > prev);
    if (improved) {
      this.records[def.id] = metric;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
      } catch {
        // ignore
      }
    }

    if (def.mode === 'time') {
      this.medal =
        metric <= def.goldTarget ? 'gold' : metric <= def.silverTarget ? 'silver' : metric <= def.bronzeTarget ? 'bronze' : 'none';
    } else {
      this.medal =
        metric >= def.goldTarget ? 'gold' : metric >= def.silverTarget ? 'silver' : metric >= def.bronzeTarget ? 'bronze' : 'none';
    }
  }

  public getActiveTrail(): TrailData | null {
    return this.activeTrail;
  }

  public getStatus(): ChallengeStatus {
    if (!this.activeDef) {
      return {
        active: false,
        id: null,
        title: '',
        mode: 'time',
        elapsedSec: 0,
        gatesPassed: 0,
        gatesTotal: 0,
        runScore: 0,
        peakSpeedKmh: 0,
        jumpDistM: 0,
        finished: false,
        medal: 'none',
        bestLabel: '',
      };
    }
    return {
      active: true,
      id: this.activeDef.id,
      title: this.activeDef.title,
      mode: this.activeDef.mode,
      elapsedSec: this.elapsedSec,
      gatesPassed: this.gates.filter((g) => g.passed).length,
      gatesTotal: this.gates.length,
      runScore: this.runScore,
      peakSpeedKmh: Math.round(this.peakSpeedKmh),
      jumpDistM: this.jumpDistM,
      finished: this.finished,
      medal: this.medal,
      bestLabel: this.getBestLabel(this.activeDef),
    };
  }
}
