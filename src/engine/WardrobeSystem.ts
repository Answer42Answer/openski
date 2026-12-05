import * as THREE from 'three';
import type { OutfitId } from '../types';

export interface OutfitPreset {
  id: OutfitId;
  name: string;
  brandTag: string;
  desc: string;
  swatchPrimary: string;
  swatchSecondary: string;
  swatchGoggle: string;
  /** Main parka body color */
  jacketPrimary: number;
  /** Shoulder yoke, upper outer sleeves & rolled storm hood color */
  jacketSecondary: number;
  /** Waterproof front zipper, cuff tabs & woven goggle strap color */
  jacketAccent: number;
  /** Jacket fabric roughness (0.32 puffer sheen .. 0.56 matte 3L Gore-Tex) */
  jacketRoughness: number;
  jacketClearcoat: number;
  /** Baggy freeride snow pants color */
  snowPants: number;
  pantsRoughness: number;
  /** Molded boots, insulated gauntlet gloves & ear-pads */
  bootsGloves: number;
  /** MIPS Alpine ski helmet shell */
  helmetShell: number;
  helmetRoughness: number;
  helmetClearcoat: number;
  /** Toric spherical mirrored Iridium goggle lens */
  goggleLens: number;
  goggleEmissive: number;
  /** Whether to wear the contoured 22L freeride backpack (false = clean hooded park silhouette!) */
  hasPack: boolean;
  packPrimary: number;
  packSecondary: number;
  packAccent: number;
  /** Matching twin-tip skis / freeride snowboard topsheet accent colors */
  gearAccent: number;
  gearBase: number;
  gearSecondary: number;
}

export const OUTFIT_PRESETS: OutfitPreset[] = [
  {
    id: 'crimson_pro',
    name: '极境绯红',
    brandTag: 'ALPHA SV · GORE-TEX PRO',
    desc: '经典高山红宽松羽绒冲锋衣 · 叠穿暗夜黑连帽衫与阔腿工装雪裤 · 24K熔金球面镜',
    swatchPrimary: '#dc2626',
    swatchSecondary: '#161922',
    swatchGoggle: '#ff941a',
    jacketPrimary: 0xd92318,
    jacketSecondary: 0x161922,
    jacketAccent: 0xff5442,
    jacketRoughness: 0.48,
    jacketClearcoat: 0.16,
    snowPants: 0x151820,
    pantsRoughness: 0.60,
    bootsGloves: 0x0e1015,
    helmetShell: 0x14171f,
    helmetRoughness: 0.22,
    helmetClearcoat: 0.78,
    goggleLens: 0xff8c1a,
    goggleEmissive: 0x4a1d00,
    hasPack: true,
    packPrimary: 0x171a22,
    packSecondary: 0x222834,
    packAccent: 0xff4234,
    gearAccent: 0xe63b2e,
    gearBase: 0x0d0f14,
    gearSecondary: 0xf1f5f9,
  },
  {
    id: 'glacier_aurora',
    name: '冰川极光',
    brandTag: 'ALTAY GLACIER · 3L SHELL',
    desc: '极地白宽松滑雪服叠穿雾凇蓝卫衣 · 深海蓝阔腿工装雪裤 · 冰魄蓝无框球面镜',
    swatchPrimary: '#eef4fa',
    swatchSecondary: '#4d7399',
    swatchGoggle: '#0ea5e9',
    jacketPrimary: 0xeef4fa,
    jacketSecondary: 0x4b7096,
    jacketAccent: 0x0ea5e9,
    jacketRoughness: 0.46,
    jacketClearcoat: 0.20,
    snowPants: 0x1b2536,
    pantsRoughness: 0.58,
    bootsGloves: 0x121722,
    helmetShell: 0xf1f5f9,
    helmetRoughness: 0.18,
    helmetClearcoat: 0.88,
    goggleLens: 0x0ea5e9,
    goggleEmissive: 0x002447,
    hasPack: true,
    packPrimary: 0xdbe5f0,
    packSecondary: 0x1e2c40,
    packAccent: 0x38bdf8,
    gearAccent: 0x0ea5e9,
    gearBase: 0x131b29,
    gearSecondary: 0xf8fafc,
  },
  {
    id: 'sunset_rose',
    name: '落日粉雾',
    brandTag: 'SUNSET ROSÉ · FREERIDE',
    desc: '阿勒泰晚霞粉Oversize雪服 · 暖奶白叠穿卫衣与阔腿灯笼雪裤 · 玫瑰金镜 · 42号限定背包',
    swatchPrimary: '#df6d88',
    swatchSecondary: '#f3ece4',
    swatchGoggle: '#fb7185',
    jacketPrimary: 0xde6b86,
    jacketSecondary: 0xf2ebe2,
    jacketAccent: 0xf43f5e,
    jacketRoughness: 0.42,
    jacketClearcoat: 0.24,
    snowPants: 0xe6dfd5,
    pantsRoughness: 0.58,
    bootsGloves: 0x15171e,
    helmetShell: 0xf3ece4,
    helmetRoughness: 0.20,
    helmetClearcoat: 0.84,
    goggleLens: 0xff6b8b,
    goggleEmissive: 0x450a1f,
    hasPack: true,
    packPrimary: 0xf2ebe2,
    packSecondary: 0x232630,
    packAccent: 0xff5c82,
    gearAccent: 0xf43f5e,
    gearBase: 0x1b1d24,
    gearSecondary: 0xf5efe8,
  },
  {
    id: 'stealth_obsidian',
    name: '暗夜黑武士',
    brandTag: 'BLACK OPS · CARBON',
    desc: '全黑宽松战术滑雪服叠穿炭灰连帽衫 · 黑武士阔腿工装雪裤 · 赤红铱金雪镜',
    swatchPrimary: '#161920',
    swatchSecondary: '#2c3342',
    swatchGoggle: '#ef4444',
    jacketPrimary: 0x14171e,
    jacketSecondary: 0x282f3d,
    jacketAccent: 0xe63b2e,
    jacketRoughness: 0.36,
    jacketClearcoat: 0.32,
    snowPants: 0x0f1116,
    pantsRoughness: 0.54,
    bootsGloves: 0x090b0e,
    helmetShell: 0x0e1015,
    helmetRoughness: 0.16,
    helmetClearcoat: 0.90,
    goggleLens: 0xef4444,
    goggleEmissive: 0x420606,
    hasPack: true,
    packPrimary: 0x101217,
    packSecondary: 0x1b202c,
    packAccent: 0xef4444,
    gearAccent: 0xe63b2e,
    gearBase: 0x090b0f,
    gearSecondary: 0x475569,
  },
  {
    id: 'retro_90s',
    name: '复古霓虹 90s',
    brandTag: 'PARK SLOPESTYLE · RETRO',
    desc: '电光蓝Oversize单板潮服叠穿琥珀金卫衣 · 卡其大廓形阔腿工装雪裤 · 翡翠绿镜',
    swatchPrimary: '#1d4ed8',
    swatchSecondary: '#f59e0b',
    swatchGoggle: '#10b981',
    jacketPrimary: 0x1d4ed8,
    jacketSecondary: 0xf59e0b,
    jacketAccent: 0x10b981,
    jacketRoughness: 0.44,
    jacketClearcoat: 0.22,
    snowPants: 0xc8b294,
    pantsRoughness: 0.64,
    bootsGloves: 0x181a20,
    helmetShell: 0xf8fafc,
    helmetRoughness: 0.18,
    helmetClearcoat: 0.86,
    goggleLens: 0x10b981,
    goggleEmissive: 0x023825,
    hasPack: true,
    packPrimary: 0x1d4ed8,
    packSecondary: 0x0f172a,
    packAccent: 0xfbbf24,
    gearAccent: 0xf59e0b,
    gearBase: 0x172554,
    gearSecondary: 0x10b981,
  },
  {
    id: 'kran_expedition',
    name: '克兰金松',
    brandTag: 'KRAN BACKCOUNTRY · EXP',
    desc: '泰加林军绿宽松大山冲锋衣叠穿赤赭卫衣 · 深灰野雪工装裤 · 救援背包',
    swatchPrimary: '#3d5443',
    swatchSecondary: '#cc6b2c',
    swatchGoggle: '#f59e0b',
    jacketPrimary: 0x3b5241,
    jacketSecondary: 0xc96828,
    jacketAccent: 0xf59e0b,
    jacketRoughness: 0.52,
    jacketClearcoat: 0.14,
    snowPants: 0x1e2124,
    pantsRoughness: 0.62,
    bootsGloves: 0x121416,
    helmetShell: 0x2f4033,
    helmetRoughness: 0.28,
    helmetClearcoat: 0.68,
    goggleLens: 0xf59e0b,
    goggleEmissive: 0x3d2000,
    hasPack: true,
    packPrimary: 0x314235,
    packSecondary: 0x19201b,
    packAccent: 0xf59e0b,
    gearAccent: 0xd97706,
    gearBase: 0x1b211c,
    gearSecondary: 0xe2e8f0,
  },
];

export function getOutfitPreset(id: OutfitId): OutfitPreset {
  return OUTFIT_PRESETS.find((o) => o.id === id) || OUTFIT_PRESETS[0];
}

/**
 * Generates a high-frequency procedural Gore-Tex Ripstop / Technical Twill micro-bump DataTexture
 * so close-up Filmer & Chase cameras resolve tactile winter fabric weave instead of smooth plastic!
 */
export function createTechnicalFabricBumpMap(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Ripstop grid reinforced threads every 8px + diagonal micro-twill weave
      const ripX = x % 8 === 0 ? 36 : 0;
      const ripY = y % 8 === 0 ? 36 : 0;
      const twill = ((x + y) % 4 < 2 ? 18 : -18) + (((x * 3 + y * 5) % 7) - 3) * 4;
      const val = Math.max(0, Math.min(255, 128 + ripX + ripY + twill));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  tex.needsUpdate = true;
  return tex;
}
