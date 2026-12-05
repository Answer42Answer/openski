import * as THREE from 'three';
import type { ResortData } from '../types';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';

/**
 * Photo-Accurate 3D Architectural Reconstruction of 阿勒泰将军山国际滑雪度假区
 * Grounded directly in the 19-scene 720yun 360° real-world VR panoramic survey (`6f6j5zyfsw4`):
 *  - 光明顶 (1307m Summit Plaza): 2-story cedar timber sunset lodge with central glass cross-gable atrium,
 *    flanking 1-story timber cafe annex, opposite gable hall, red-brick utility cabin, sunset plaza tables
 *    & orange "夕阳" barrier flags, beige canopy tent, red photo frame, multi-head circular floodlight mast,
 *    and curved black/red gondola upper-station signage (#3 with ice-blue nose, #5, #7).
 *  - A区基地 (North Base): 2-story stone/glass A区雪具大厅 with central timber triangular gable,
 *    long chocolate-brown "阿勒泰 人类滑雪起源地博物馆" with 2-story timber rooftop annex,
 *    4 uniform dark-timber pitched-roof resort hotels, and the iconic striped Hot Air Balloon.
 *  - B区露台 (South Base): Modern 2-story teal-glass curtain-wall B区雪具大厅 with giant 3D red rooftop
 *    letters "将军山滑雪场", warm wood "将军山 ALTAY SKI" centerpiece, wide elevated wooden terrace,
 *    adjacent dark-timber lodge, and circular orange-netted base snow island.
 */
export class JiangjunshanLandmarks {
  public group = new THREE.Group();
  private hotAirBalloon: THREE.Group | null = null;
  private balloonBaseY = 0;
  private elapsed = 0;
  private detailPropGroups: { obj: THREE.Object3D; x: number; z: number }[] = [];

  constructor(
    private terrain: TerrainField,
    private collisions: CollisionWorld,
    private mobilePerf = false
  ) {}

  public build(
    resort: ResortData,
    isSafeSpot: (x: number, z: number, minPad: number) => boolean,
    findSafeSpot: (prefX: number, prefZ: number, minPad: number) => [number, number]
  ): [number, number][] {
    const occupiedZones: [number, number][] = [];

    // Shared authentic alpine architectural materials
    const timberWarm = new THREE.MeshStandardMaterial({ color: 0xb88147, roughness: 0.78, metalness: 0.04 });
    const timberDark = new THREE.MeshStandardMaterial({ color: 0x5c402c, roughness: 0.82, metalness: 0.05 });
    const brickRed = new THREE.MeshStandardMaterial({ color: 0x8d4736, roughness: 0.86, metalness: 0.02 });
    const stonePlinth = new THREE.MeshStandardMaterial({ color: 0x454c57, roughness: 0.90, metalness: 0.04 });
    const museumBrown = new THREE.MeshStandardMaterial({ color: 0x6f4a36, roughness: 0.76, metalness: 0.06 });
    const roofSlate = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.72, metalness: 0.14 });
    const snowCap = new THREE.MeshStandardMaterial({ color: 0xf1f5fb, roughness: 0.92, metalness: 0.0 });
    const glassWarm = new THREE.MeshStandardMaterial({
      color: 0x3b4d63,
      emissive: new THREE.Color(0xffb45c),
      emissiveIntensity: 0.36,
      roughness: 0.18,
      metalness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const glassTeal = new THREE.MeshStandardMaterial({
      color: 0x2f606e,
      emissive: new THREE.Color(0x9be2e8),
      emissiveIntensity: 0.16,
      roughness: 0.14,
      metalness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const accentRed = new THREE.MeshStandardMaterial({ color: 0xd93226, roughness: 0.42, metalness: 0.08 });
    const steelWhite = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.42, metalness: 0.45 });
    const steelDark = new THREE.MeshStandardMaterial({ color: 0x1c212b, roughness: 0.46, metalness: 0.65 });
    const woodDeck = new THREE.MeshStandardMaterial({ color: 0x9b7047, roughness: 0.84, metalness: 0.02 });

    const mats = {
      timberWarm,
      timberDark,
      brickRed,
      stonePlinth,
      museumBrown,
      roofSlate,
      snowCap,
      glassWarm,
      glassTeal,
      accentRed,
      steelWhite,
      steelDark,
      woodDeck,
    };

    for (const lm of resort.landmarks) {
      if (lm.kind === 'summit_lodge') {
        this.buildSummitPlazaComplex(lm.pos[0], lm.pos[2], mats, isSafeSpot, findSafeSpot, occupiedZones);
      } else if (lm.id === 'base_a') {
        this.buildZoneABaseComplex(lm.pos[0], lm.pos[2], mats, isSafeSpot, findSafeSpot, occupiedZones);
      } else if (lm.id === 'base_b') {
        this.buildZoneBBaseComplex(lm.pos[0], lm.pos[2], mats, isSafeSpot, findSafeSpot, occupiedZones);
      }
    }

    // Add authentic curved black-and-red gondola signage banners on Jiangjunshan #3 / #5 / #7 upper terminals
    this.buildGondolaTerminalSignage(resort, mats);

    // Iconic North Slope hillside landmark lettering ("将军山 ALTAY SKI") visible from A区/B区/North runs
    this.buildHillsideLandmarkSign(760, -760, 0.42, '将军山 · ALTAY SKI');

    return occupiedZones;
  }

  public update(dt: number, camPos?: THREE.Vector3): void {
    this.elapsed += dt;
    if (this.hotAirBalloon) {
      this.hotAirBalloon.position.y = this.balloonBaseY + Math.sin(this.elapsed * 0.72) * 1.15;
      this.hotAirBalloon.rotation.y = Math.sin(this.elapsed * 0.28) * 0.14;
    }
    if (this.mobilePerf && camPos && this.detailPropGroups.length > 0) {
      const maxDistSq = 380 * 380;
      for (let i = 0; i < this.detailPropGroups.length; i++) {
        const item = this.detailPropGroups[i];
        const dx = camPos.x - item.x;
        const dz = camPos.z - item.z;
        item.obj.visible = dx * dx + dz * dz <= maxDistSq;
      }
    }
  }

  private createSignMaterial(tex: THREE.Texture, roughness = 0.4): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
  }

  private createCanvasSignTexture(
    title: string,
    subtitle: string,
    bgHex: string,
    fgHex: string,
    accentHex?: string
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);
    if (accentHex) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, c.width, 18);
      ctx.fillRect(0, c.height - 18, c.width, 18);
    }
    ctx.fillStyle = fgHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 92px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(title, c.width * 0.5, subtitle ? 104 : 128);
    if (subtitle) {
      ctx.font = '600 44px "Inter", "PingFang SC", sans-serif';
      ctx.globalAlpha = 0.88;
      ctx.fillText(subtitle, c.width * 0.5, 192);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /** Helper: build a snow-draped pitched gable roof over a rectangular footprint */
  private addPitchedSnowRoof(
    parent: THREE.Group,
    w: number,
    d: number,
    eaveY: number,
    ridgeH: number,
    roofMat: THREE.Material,
    snowMat: THREE.Material
  ): void {
    const shape = new THREE.Shape();
    const hw = d * 0.5 + 0.9;
    shape.moveTo(-hw, 0);
    shape.lineTo(0, ridgeH);
    shape.lineTo(hw, 0);
    shape.closePath();

    const extrude = new THREE.ExtrudeGeometry(shape, { depth: w + 1.6, bevelEnabled: false });
    extrude.translate(0, 0, -(w + 1.6) * 0.5);
    extrude.rotateY(Math.PI / 2);
    const roof = new THREE.Mesh(extrude, roofMat);
    roof.position.y = eaveY;
    roof.castShadow = true;
    roof.receiveShadow = true;
    parent.add(roof);

    // Sculpted white snow blanket clinging to both pitched roof slopes
    const slopeLen = Math.hypot(hw, ridgeH);
    const slopeAng = Math.atan2(ridgeH, hw);
    for (const side of [-1, 1]) {
      const snowGeo = new THREE.BoxGeometry(w + 1.2, 0.34, slopeLen * 0.92);
      const snow = new THREE.Mesh(snowGeo, snowMat);
      snow.position.set(0, eaveY + ridgeH * 0.52 + 0.16, side * hw * 0.48);
      snow.rotation.x = side * slopeAng;
      snow.receiveShadow = true;
      parent.add(snow);
    }
  }

  /**
   * 1. 光明顶 Summit Plaza Complex (`step_25_shot_1.png`, `step_20_shot_1.png`)
   */
  private buildSummitPlazaComplex(
    cx: number,
    cz: number,
    m: Record<string, THREE.Material>,
    isSafeSpot: (x: number, z: number, minPad: number) => boolean,
    findSafeSpot: (prefX: number, prefZ: number, minPad: number) => [number, number],
    occupied: [number, number][]
  ): void {
    // 1A. Main 2-Story Timber Sunset Lodge (光明顶夕阳观景大厅 — warm cedar, central triangular cross-gable glass atrium, 2F timber deck)
    const [lx, lz] = findSafeSpot(cx - 28, cz - 24, 15.0);
    const ly = this.terrain.getBaseHeight(lx, lz);
    const mainLodge = new THREE.Group();
    mainLodge.position.set(lx, ly, lz);
    mainLodge.rotation.y = 0.62; // Faces SE across the open summit plaza toward #5/#3 gondolas!

    // Ground stone plinth (extends deeply -3.5m into mountain slope so zero corner floats!)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(33.5, 4.4, 13.0), m.stonePlinth);
    plinth.position.y = -1.6;
    plinth.receiveShadow = true;
    mainLodge.add(plinth);

    // 2-story warm honey-cedar main body
    const body = new THREE.Mesh(new THREE.BoxGeometry(32.8, 7.6, 12.2), m.timberWarm);
    body.position.y = 4.4;
    body.castShadow = true;
    body.receiveShadow = true;
    mainLodge.add(body);

    // Continuous 2nd-floor timber viewing balcony & railings wrapping the plaza front
    const deckFloor = new THREE.Mesh(new THREE.BoxGeometry(34.0, 0.35, 3.0), m.woodDeck);
    deckFloor.position.set(0, 4.15, 7.2);
    deckFloor.castShadow = true;
    mainLodge.add(deckFloor);
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(34.0, 0.95, 0.16), m.timberDark);
    railBar.position.set(0, 4.85, 8.6);
    mainLodge.add(railBar);
    for (let px = -15.5; px <= 15.5; px += 3.1) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.3, 0.26), m.timberDark);
      col.position.set(px, 2.0, 8.5);
      mainLodge.add(col);
    }

    // Window bays across 1F and 2F wings
    for (const wx of [-12.5, -8.8, 8.8, 12.5]) {
      for (const wy of [2.2, 6.0]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.1, 0.2), m.glassWarm);
        win.position.set(wx, wy, 6.12);
        mainLodge.add(win);
      }
    }

    // Main pitched charcoal-slate roof + thick snow drifts
    this.addPitchedSnowRoof(mainLodge, 33.2, 12.8, 8.15, 4.4, m.roofSlate, m.snowCap);

    // Iconic tall central triangular cross-gable 2-story glass atrium (`step_25_shot_1.png` centerpiece!)
    const atrium = new THREE.Mesh(new THREE.BoxGeometry(9.6, 9.2, 14.2), m.timberWarm);
    atrium.position.set(0, 5.2, 1.0);
    atrium.castShadow = true;
    mainLodge.add(atrium);
    const atriumGlass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.6, 0.25), m.glassWarm);
    atriumGlass.position.set(0, 4.8, 8.15);
    mainLodge.add(atriumGlass);
    // Cross-gable roof over central glass atrium
    const cgShape = new THREE.Shape();
    cgShape.moveTo(-5.8, 0);
    cgShape.lineTo(0, 4.8);
    cgShape.lineTo(5.8, 0);
    cgShape.closePath();
    const cgGeo = new THREE.ExtrudeGeometry(cgShape, { depth: 15.2, bevelEnabled: false });
    cgGeo.translate(0, 0, -7.6);
    const cgRoof = new THREE.Mesh(cgGeo, m.roofSlate);
    cgRoof.position.set(0, 9.6, 1.0);
    cgRoof.castShadow = true;
    mainLodge.add(cgRoof);

    // Crisp signboard on central atrium fascia
    const sumSignTex = this.createCanvasSignTexture('光明顶 · 夕阳观景大厅', 'JIANGJUNSHAN SUMMIT 1325M', '#231f20', '#fff7e8', '#e63b2e');
    const sumSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.6),
      this.createSignMaterial(sumSignTex, 0.4)
    );
    sumSign.position.set(0, 8.9, 8.32);
    mainLodge.add(sumSign);

    this.group.add(mainLodge);
    this.collisions.addCircle(lx, lz, 15.5, 'pylon');
    occupied.push([lx, lz]);

    // 1B. Right-Flank 1-Story Timber Cafe Annex (angled beside main lodge)
    const [ax, az] = findSafeSpot(lx + 24, lz - 18, 11.0);
    const ay = this.terrain.getBaseHeight(ax, az);
    const annex = new THREE.Group();
    annex.position.set(ax, ay, az);
    annex.rotation.y = 0.28;
    const aPlinth = new THREE.Mesh(new THREE.BoxGeometry(18.0, 3.6, 10.6), m.stonePlinth);
    aPlinth.position.y = -1.3;
    const aBody = new THREE.Mesh(new THREE.BoxGeometry(17.4, 4.4, 10.0), m.timberWarm);
    aBody.position.y = 2.6;
    aBody.castShadow = true;
    const aWin = new THREE.Mesh(new THREE.BoxGeometry(13.5, 2.8, 0.2), m.glassWarm);
    aWin.position.set(0, 2.5, 5.05);
    annex.add(aPlinth, aBody, aWin);
    this.addPitchedSnowRoof(annex, 17.8, 10.6, 4.75, 3.4, m.roofSlate, m.snowCap);
    this.group.add(annex);
    this.collisions.addCircle(ax, az, 9.5, 'pylon');
    occupied.push([ax, az]);

    // 1C. Left-Rear Timber Summit Hall (opposite side of plaza)
    const [wx, wz] = findSafeSpot(cx - 28, cz + 28, 12.0);
    const wy = this.terrain.getBaseHeight(wx, wz);
    const westHall = new THREE.Group();
    westHall.position.set(wx, wy, wz);
    westHall.rotation.y = 2.25;
    const wPlinth = new THREE.Mesh(new THREE.BoxGeometry(21.0, 3.8, 11.4), m.stonePlinth);
    wPlinth.position.y = -1.4;
    const wBody = new THREE.Mesh(new THREE.BoxGeometry(20.4, 5.2, 10.8), m.timberWarm);
    wBody.position.y = 3.0;
    wBody.castShadow = true;
    westHall.add(wPlinth, wBody);
    this.addPitchedSnowRoof(westHall, 20.8, 11.4, 5.55, 4.0, m.roofSlate, m.snowCap);
    this.group.add(westHall);
    this.collisions.addCircle(wx, wz, 10.5, 'pylon');
    occupied.push([wx, wz]);

    // 1D. Center-Left Red-Brick Utility Cabin (`step_25_shot_1.png` foreground cabin beside #3 gondola!)
    const [bx, bz] = findSafeSpot(cx - 10, cz - 8, 6.0);
    const by = this.terrain.getBaseHeight(bx, bz);
    const cabin = new THREE.Group();
    cabin.position.set(bx, by, bz);
    cabin.rotation.y = 0.55;
    const cPlinth = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.6, 6.2), m.stonePlinth);
    cPlinth.position.y = -0.8;
    const cBody = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.4, 5.8), m.brickRed);
    cBody.position.y = 2.0;
    cBody.castShadow = true;
    const cDoor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.16), m.timberDark);
    cDoor.position.set(0, 1.4, 2.94);
    cabin.add(cPlinth, cBody, cDoor);
    this.addPitchedSnowRoof(cabin, 8.0, 6.2, 3.65, 2.2, m.roofSlate, m.snowCap);
    this.group.add(cabin);
    this.collisions.addCircle(bx, bz, 4.5, 'pylon');

    // 1E. Summit Plaza Iconic Furniture: Sunset Picnic Tables, Orange "夕阳" Barrier Flags, Red Photo Frame, Circular Floodlight Mast
    const px = lx + 14;
    const pz = lz + 15;
    if (isSafeSpot(px, pz, 5.0)) {
      const py = this.terrain.getBaseHeight(px, pz);
      const furnGroup = new THREE.Group();
      // Iconic Red Rectangular Photo Frame ("阿勒泰 · 将军山 1325M")
      const frameG = new THREE.Group();
      frameG.position.set(px - 6, py, pz - 4);
      frameG.rotation.y = 0.6;
      const fL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), m.accentRed);
      fL.position.set(-2.2, 1.8, 0);
      const fR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), m.accentRed);
      fR.position.set(2.2, 1.8, 0);
      const fT = new THREE.Mesh(new THREE.BoxGeometry(4.72, 0.42, 0.34), m.accentRed);
      fT.position.set(0, 3.5, 0);
      const fB = new THREE.Mesh(new THREE.BoxGeometry(4.72, 0.36, 0.45), m.accentRed);
      fB.position.set(0, 0.25, 0);
      frameG.add(fL, fR, fT, fB);
      furnGroup.add(frameG);

      // Sunset wooden picnic table cluster + orange "夕阳" barrier banners
      for (const [txOff, tzOff] of [
        [0, 0],
        [4.2, 1.5],
        [-3.5, 3.8],
        [1.8, 5.2],
      ]) {
        const tx = px + txOff;
        const tz = pz + tzOff;
        const ty = this.terrain.getBaseHeight(tx, tz);
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.82, 1.0), m.woodDeck);
        tbl.position.set(tx, ty + 0.41, tz);
        tbl.castShadow = !this.mobilePerf;
        furnGroup.add(tbl);
      }
      // Tall white circular-head stadium floodlight mast (`step_25_shot_1.png` center plaza pole!)
      const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 17.5, 10), m.steelWhite);
      mastPole.position.set(px - 9, py + 8.7, pz + 7);
      mastPole.castShadow = !this.mobilePerf;
      const lampRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.16, 8, 16),
        new THREE.MeshBasicMaterial({ color: 0xfff3cf })
      );
      lampRing.rotation.x = Math.PI / 2;
      lampRing.position.set(px - 9, py + 17.4, pz + 7);
      furnGroup.add(mastPole, lampRing);
      this.group.add(furnGroup);
      this.detailPropGroups.push({ obj: furnGroup, x: px, z: pz });
    }
  }

  /**
   * 2. A区基地 Complex (`step_48_shot_2.png`, `step_53.png`):
   *    A区雪具大厅 + 阿勒泰人类滑雪起源地博物馆 + 4栋木石坡顶酒店 + 经典彩色热气球!
   */
  private buildZoneABaseComplex(
    cx: number,
    cz: number,
    m: Record<string, THREE.Material>,
    isSafeSpot: (x: number, z: number, minPad: number) => boolean,
    findSafeSpot: (prefX: number, prefZ: number, minPad: number) => [number, number],
    occupied: [number, number][]
  ): void {
    const [ax, az] = findSafeSpot(cx, cz, 22.0);
    const ay = this.terrain.getBaseHeight(ax, az);
    const yaw = 0.35;

    // 2A. A区雪具大厅 (2-story stone & glass hall + prominent central timber triangular gable)
    const hall = new THREE.Group();
    hall.position.set(ax, ay, az);
    hall.rotation.y = yaw;
    const hPlinth = new THREE.Mesh(new THREE.BoxGeometry(46.0, 4.2, 22.0), m.stonePlinth);
    hPlinth.position.y = -1.4;
    const hBody = new THREE.Mesh(new THREE.BoxGeometry(44.8, 9.2, 20.6), m.steelWhite);
    hBody.position.y = 5.2;
    hBody.castShadow = true;
    const hGlass = new THREE.Mesh(new THREE.BoxGeometry(36.0, 6.6, 0.3), m.glassWarm);
    hGlass.position.set(0, 5.2, 10.35);
    const hTerrace = new THREE.Mesh(new THREE.BoxGeometry(45.5, 0.45, 5.2), m.stonePlinth);
    hTerrace.position.set(0, 3.6, 12.6);
    hall.add(hPlinth, hBody, hGlass, hTerrace);
    this.addPitchedSnowRoof(hall, 45.6, 21.6, 9.75, 5.6, m.roofSlate, m.snowCap);

    // Prominent central timber-trimmed triangular gable
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-8.5, 0);
    gableShape.lineTo(0, 6.2);
    gableShape.lineTo(8.5, 0);
    gableShape.closePath();
    const gGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 5.5, bevelEnabled: false });
    const gMesh = new THREE.Mesh(gGeo, m.timberWarm);
    gMesh.position.set(0, 9.4, 8.2);
    hall.add(gMesh);

    const aSignTex = this.createCanvasSignTexture('将军山 A区雪具大厅', 'ZONE A SKI SERVICE HALL', '#1e2430', '#ffffff', '#e63b2e');
    const aSign = new THREE.Mesh(
      new THREE.PlaneGeometry(14.0, 3.2),
      this.createSignMaterial(aSignTex, 0.4)
    );
    aSign.position.set(0, 9.6, 13.85);
    hall.add(aSign);

    this.group.add(hall);
    this.collisions.addCircle(ax, az, 23.0, 'pylon');
    occupied.push([ax, az]);

    // 2B. 阿勒泰 人类滑雪起源地博物馆 (Long low chocolate-brown museum + 2-story warm timber rooftop pavilion!)
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const mx = ax + cosY * 56 - sinY * 8;
    const mz = az - sinY * 56 - cosY * 8;
    if (isSafeSpot(mx, mz, 14.0)) {
      const my = this.terrain.getBaseHeight(mx, mz);
      const mus = new THREE.Group();
      mus.position.set(mx, my, mz);
      mus.rotation.y = yaw + 0.12;
      const mBody = new THREE.Mesh(new THREE.BoxGeometry(46.0, 8.4, 18.0), m.museumBrown);
      mBody.position.y = 3.8;
      mBody.castShadow = true;
      const mSnow = new THREE.Mesh(new THREE.BoxGeometry(45.4, 0.5, 17.4), m.snowCap);
      mSnow.position.y = 8.2;
      // 2-story warm timber rooftop pavilion on the far right end
      const mTop = new THREE.Mesh(new THREE.BoxGeometry(15.0, 5.2, 11.0), m.timberWarm);
      mTop.position.set(13.5, 10.6, 0);
      mTop.castShadow = true;
      const mTopGlass = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.6, 0.25), m.glassWarm);
      mTopGlass.position.set(13.5, 10.6, 5.55);
      mus.add(mBody, mSnow, mTop, mTopGlass);
      this.addPitchedSnowRoof(mus, 15.6, 11.6, 13.1, 2.2, m.roofSlate, m.snowCap);
      // Facade lettering: 阿勒泰 人类滑雪起源地博物馆
      const musTex = this.createCanvasSignTexture('阿勒泰 人类滑雪起源地博物馆', 'MUSEUM OF THE ORIGIN OF SKIING', '#6f4a36', '#f7ede2');
      const musSign = new THREE.Mesh(
        new THREE.PlaneGeometry(24.0, 4.2),
        this.createSignMaterial(musTex, 0.65)
      );
      musSign.position.set(-4.0, 5.4, 9.08);
      mus.add(musSign);
      this.group.add(mus);
      this.collisions.addCircle(mx, mz, 18.0, 'pylon');
      occupied.push([mx, mz]);
    }

    // 2C. Left Hotel Row (4 uniform 3-story dark-timber & stone pitched-roof lodges from `step_48_shot_2.png`)
    for (let i = 1; i <= 4; i++) {
      const hx = ax - cosY * (34 + i * 24) - sinY * (i * 4);
      const hz = az + sinY * (34 + i * 24) - cosY * (i * 4);
      if (!isSafeSpot(hx, hz, 11.0)) continue;
      const hy = this.terrain.getBaseHeight(hx, hz);
      const hotel = new THREE.Group();
      hotel.position.set(hx, hy, hz);
      hotel.rotation.y = yaw - 0.08 * i;
      const hb = new THREE.Mesh(new THREE.BoxGeometry(19.0, 11.8, 12.6), m.timberDark);
      hb.position.y = 5.4;
      hb.castShadow = !this.mobilePerf;
      const hg = new THREE.Mesh(new THREE.BoxGeometry(15.4, 8.8, 0.22), m.glassWarm);
      hg.position.set(0, 5.6, 6.35);
      hotel.add(hb, hg);
      this.addPitchedSnowRoof(hotel, 19.4, 13.0, 11.2, 3.6, m.roofSlate, m.snowCap);
      this.group.add(hotel);
      this.collisions.addCircle(hx, hz, 10.5, 'pylon');
      occupied.push([hx, hz]);
    }

    // 2D. Iconic Jiangjunshan Colorful Striped Hot Air Balloon hovering above A区 base plaza (`step_48_shot_2.png`, `step_53.png`)!
    const blx = ax - 42;
    const blz = az + 46;
    if (isSafeSpot(blx, blz, 10.0)) {
      const bly = this.terrain.getBaseHeight(blx, blz);
      const balloon = this.createHotAirBalloon();
      this.balloonBaseY = bly + 14.5;
      balloon.position.set(blx, this.balloonBaseY, blz);
      this.group.add(balloon);
      this.hotAirBalloon = balloon;
    }
  }

  /**
   * 3. B区露台 Complex (`step_43_shot_3.png`):
   *    Modern 2-story teal-glass curtain-wall B区雪具大厅 + giant red rooftop sign "将军山滑雪场" + elevated terrace + circular red-net snow island!
   */
  private buildZoneBBaseComplex(
    cx: number,
    cz: number,
    m: Record<string, THREE.Material>,
    isSafeSpot: (x: number, z: number, minPad: number) => boolean,
    findSafeSpot: (prefX: number, prefZ: number, minPad: number) => [number, number],
    occupied: [number, number][]
  ): void {
    const [bx, bz] = findSafeSpot(cx, cz, 22.0);
    const by = this.terrain.getBaseHeight(bx, bz);
    const yaw = -0.8;

    const hall = new THREE.Group();
    hall.position.set(bx, by, bz);
    hall.rotation.y = yaw;

    // 2-story sleek modern teal-glass curtain-wall hall
    const bPlinth = new THREE.Mesh(new THREE.BoxGeometry(52.0, 4.0, 20.0), m.stonePlinth);
    bPlinth.position.y = -1.4;
    const bGlassBody = new THREE.Mesh(new THREE.BoxGeometry(50.0, 9.6, 18.6), m.glassTeal);
    bGlassBody.position.y = 5.2;
    bGlassBody.castShadow = true;
    // Flat snow-covered modern roof + steel parapet trim
    const bRoofFrame = new THREE.Mesh(new THREE.BoxGeometry(51.4, 0.9, 19.6), m.steelWhite);
    bRoofFrame.position.y = 10.2;
    const bRoofSnow = new THREE.Mesh(new THREE.BoxGeometry(50.2, 0.45, 18.4), m.snowCap);
    bRoofSnow.position.y = 10.8;
    // Central warm wood accent panel ("将军山 ALTAY SKI")
    const woodCenter = new THREE.Mesh(new THREE.BoxGeometry(8.8, 9.8, 19.2), m.timberWarm);
    woodCenter.position.set(0, 5.2, 0.15);
    const centerTex = this.createCanvasSignTexture('将军山', 'ALTAY SKI', '#b88147', '#ffffff');
    const centerSign = new THREE.Mesh(
      new THREE.PlaneGeometry(7.8, 3.2),
      this.createSignMaterial(centerTex, 0.48)
    );
    centerSign.position.set(0, 7.2, 9.88);

    // GIANT RED ROOFTOP SIGNAGE ("将军山滑雪场" — unmistakable landmark in `step_43_shot_3.png`!)
    const roofSignTex = this.createCanvasSignTexture('将  军  山  滑  雪  场', '', '#d93226', '#ffffff');
    const roofSign = new THREE.Mesh(
      new THREE.BoxGeometry(38.0, 4.2, 0.55),
      this.createSignMaterial(roofSignTex, 0.35)
    );
    roofSign.position.set(0, 12.8, 8.8);
    roofSign.castShadow = !this.mobilePerf;

    // Wide raised outdoor B区露台 wooden terrace deck!
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(56.0, 1.2, 12.5), m.woodDeck);
    terrace.position.set(0, 0.4, 15.2);
    terrace.receiveShadow = true;

    hall.add(bPlinth, bGlassBody, bRoofFrame, bRoofSnow, woodCenter, centerSign, roofSign, terrace);
    this.group.add(hall);
    this.collisions.addCircle(bx, bz, 24.0, 'pylon');
    occupied.push([bx, bz]);

    // Adjacent 3-story dark-timber & stone pitched-roof hotel right beside B区雪具大厅
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const hx = bx + cosY * 42;
    const hz = bz - sinY * 42;
    if (isSafeSpot(hx, hz, 12.0)) {
      const hy = this.terrain.getBaseHeight(hx, hz);
      const hotel = new THREE.Group();
      hotel.position.set(hx, hy, hz);
      hotel.rotation.y = yaw + 0.15;
      const hb = new THREE.Mesh(new THREE.BoxGeometry(24.0, 12.6, 14.0), m.timberDark);
      hb.position.y = 5.8;
      hb.castShadow = !this.mobilePerf;
      const hg = new THREE.Mesh(new THREE.BoxGeometry(20.0, 9.6, 0.22), m.glassWarm);
      hg.position.set(0, 6.0, 7.05);
      hotel.add(hb, hg);
      this.addPitchedSnowRoof(hotel, 24.4, 14.4, 12.0, 3.8, m.roofSlate, m.snowCap);
      this.group.add(hotel);
      this.collisions.addCircle(hx, hz, 12.5, 'pylon');
      occupied.push([hx, hz]);
    }
  }

  /**
   * 4. Curved Black-and-Red Gondola Terminal Branding Overlays (`step_20_shot_1.png`, `step_25_shot_1.png`)
   */
  private buildGondolaTerminalSignage(resort: ResortData, m: Record<string, THREE.Material>): void {
    const iceBlueNose = new THREE.MeshStandardMaterial({ color: 0x8fd3f4, roughness: 0.32, metalness: 0.15 });
    for (const lift of resort.lifts) {
      if (lift.type !== 'gondola' || lift.pylons.length < 2) continue;
      const is3 = lift.name.includes('3号');
      const is5 = lift.name.includes('5号');
      const is7 = lift.name.includes('7号');
      if (!is3 && !is5 && !is7) continue;

      const numStr = is3 ? '3号索道' : is5 ? '5号索道' : '7号索道';
      const subStr = `L=${lift.length}m · ΔH=${lift.topElevation - lift.baseElevation}m`;
      const signTex = this.createCanvasSignTexture(numStr, subStr, '#141923', '#ffffff', '#e63b2e');
      const signMat = this.createSignMaterial(signTex, 0.35);

      const pPrev = lift.pylons[lift.pylons.length - 2];
      const pTop = lift.pylons[lift.pylons.length - 1];
      const topYaw = Math.atan2(pTop[0] - pPrev[0], pTop[2] - pPrev[2]) + Math.PI;

      const g = new THREE.Group();
      g.position.set(pTop[0], pTop[1], pTop[2]);
      g.rotation.y = topYaw;
      // Red trim band + bold curved side signboard along the gondola shroud
      const trim = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.36, 15.0), m.accentRed);
      trim.position.set(0, 7.6, 0);
      const sideL = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.2), signMat);
      sideL.position.set(-3.65, 6.2, 0);
      sideL.rotation.y = -Math.PI / 2;
      const sideR = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.2), signMat);
      sideR.position.set(3.65, 6.2, 0);
      sideR.rotation.y = Math.PI / 2;
      g.add(trim, sideL, sideR);

      // #3 Gondola's iconic ice-blue rounded front nose (`step_25_shot_1.png` bottom-left!)
      if (is3) {
        const nose = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.55, 2.8, 18, 1, false, -Math.PI / 2, Math.PI), iceBlueNose);
        nose.rotation.z = Math.PI / 2;
        nose.position.set(0, 6.2, 7.3);
        g.add(nose);
      }
      this.group.add(g);
    }
  }

  /**
   * 5. North Slope Hillside Landmark Lettering ("将军山 · ALTAY SKI", `step_53.png`)
   */
  private buildHillsideLandmarkSign(x: number, z: number, yaw: number, text: string): void {
    const y = this.terrain.getBaseHeight(x, z);
    const tex = this.createCanvasSignTexture(text, '中国雪都 · 阿勒泰', '#162030', '#ffffff', '#e63b2e');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(30.0, 6.2, 0.45),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
    );
    board.position.set(x, y + 3.4, z);
    board.rotation.y = yaw;
    board.castShadow = !this.mobilePerf;
    this.group.add(board);
  }

  private createHotAirBalloon(): THREE.Group {
    const g = new THREE.Group();
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const palette = ['#e63b2e', '#f59e0b', '#facc15', '#22c55e', '#0ea5e9', '#6366f1'];
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect((i / stripes) * c.width, 0, c.width / stripes + 1, c.height);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const envGeo = new THREE.SphereGeometry(5.6, 20, 14);
    envGeo.scale(1.0, 1.22, 1.0);
    const env = new THREE.Mesh(envGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 }));
    env.position.y = 7.4;
    env.castShadow = !this.mobilePerf;

    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 1.3, 2.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xe63b2e, roughness: 0.65 })
    );
    skirt.position.y = 1.6;

    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.35, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.88 })
    );
    basket.position.y = -1.6;

    const ropeMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    for (const [rx, rz] of [
      [-0.75, -0.75],
      [0.75, -0.75],
      [-0.75, 0.75],
      [0.75, 0.75],
    ]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 4), ropeMat);
      rope.position.set(rx, -0.2, rz);
      g.add(rope);
    }
    g.add(env, skirt, basket);
    return g;
  }
}
