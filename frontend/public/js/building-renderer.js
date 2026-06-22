// ============================================================
// building-renderer.js — Three.js AR overlay renderer
// ============================================================
// Requires: Three.js, GLTFLoader loaded via importmap / CDN

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import CONFIG from "./config.js";
import { gpsToNormalized } from "./aruco-detector.js";

export class BuildingRenderer {
  constructor(overlayCanvas) {
    this.canvas = overlayCanvas;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.buildings = new Map(); // buildingId → THREE.Object3D
    this.loader = null;
    this._homography = null;
    this._frameW = 0;
    this._frameH = 0;
  }

  init(videoWidth, videoHeight) {
    this._frameW = videoWidth;
    this._frameH = videoHeight;

    // Three.js scene
    this.scene = new THREE.Scene();

    // Orthographic camera — kita project 3D ke 2D layar manual
    // menggunakan homografi, bukan PnP pose estimation
    this.camera = new THREE.OrthographicCamera(
      0,
      videoWidth,
      videoHeight,
      0,
      -1000,
      1000
    );
    this.camera.position.z = 500;
    this.camera.updateProjectionMatrix();

    // Renderer transparan di atas video
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
    });
    this.renderer.setSize(videoWidth, videoHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);

    // Ambient + directional light
    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    this.scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffffff, 0.8);
    dir.position.set(100, 200, 100);
    this.scene.add(dir);

    // GLTF loader
    this.loader = new GLTFLoader();

    console.log("[BuildingRenderer] Three.js init ✓");
  }

  /**
   * Update homografi dari ArUco detection
   */
  setHomography(homography) {
    this._homography = homography;
  }

  /**
   * Load & tampilkan bangunan dari API response
   * @param {Array} buildings - [{id, lng, lat, height_m, glb_url, name, ...}]
   */
  async addBuildings(buildings) {
    for (const b of buildings) {
      if (this.buildings.has(b.id)) continue; // sudah ada

      // Cek apakah ada GLB URL
      if (b.glb_url) {
        this._loadGLB(b);
      } else {
        // Fallback: buat box geometry dari footprint
        this._createBox(b);
      }
    }
  }

  _createBox(building) {
    const { u, v } = gpsToNormalized(building.lng, building.lat);
    const screenPos = this._project(u, v);
    if (!screenPos) return;

    // Scale tinggi: 1m ≈ 5 pixel (sesuaikan)
    const heightPx = (building.height_m || 10) * 5;
    const widthPx = 12;

    const geo = new THREE.BoxGeometry(widthPx, heightPx, widthPx);
    const mat = new THREE.MeshPhongMaterial({
      color: this._colorByHeight(building.height_m || 10),
      transparent: true,
      opacity: 0.85,
    });
    const mesh = new THREE.Mesh(geo, mat);

    // Outline/wireframe untuk gaya blueprint
    const edges = new THREE.EdgesGeometry(geo);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x00d4ff,
      linewidth: 1,
    });
    const wireframe = new THREE.LineSegments(edges, lineMat);
    mesh.add(wireframe);

    mesh.position.set(screenPos.x, screenPos.y, 0);
    mesh.userData = building;
    this.scene.add(mesh);
    this.buildings.set(building.id, mesh);
  }

  _loadGLB(building) {
    const { u, v } = gpsToNormalized(building.lng, building.lat);
    const screenPos = this._project(u, v);
    if (!screenPos) return;

    this.loader.load(
      building.glb_url,
      (gltf) => {
        const model = gltf.scene;
        model.position.set(screenPos.x, screenPos.y, 0);
        model.scale.setScalar(
          CONFIG.BUILDING_SCALE * (building.scale_factor || 1)
        );
        model.userData = building;

        // Transparensi pada semua mesh
        model.traverse((child) => {
          if (child.isMesh) {
            child.material.transparent = true;
            child.material.opacity = 0.9;
          }
        });

        this.scene.add(model);
        this.buildings.set(building.id, model);
      },
      undefined,
      (err) =>
        console.warn(`[BuildingRenderer] GLB load error: ${building.id}`, err)
    );
  }

  /**
   * Update posisi semua bangunan sesuai homografi terbaru
   * Dipanggil setiap frame karena kamera bisa bergerak
   */
  updatePositions() {
    if (!this._homography) return;

    this.buildings.forEach((obj, id) => {
      const b = obj.userData;
      if (!b.lng || !b.lat) return;

      const { u, v } = gpsToNormalized(b.lng, b.lat);
      const pos = this._project(u, v);
      if (pos) {
        obj.position.x = pos.x;
        obj.position.y = pos.y;
      }
    });
  }

  /**
   * Hapus bangunan yang keluar dari viewport / tidak relevan
   */
  clearBuildings() {
    this.buildings.forEach((obj) => this.scene.remove(obj));
    this.buildings.clear();
  }

  /**
   * Hapus bangunan spesifik
   */
  removeBuilding(id) {
    const obj = this.buildings.get(id);
    if (obj) {
      this.scene.remove(obj);
      this.buildings.delete(id);
    }
  }

  render() {
    if (!this.renderer) return;
    this.renderer.render(this.scene, this.camera);
  }

  // Project normalized maket coords → screen pixel
  _project(u, v) {
    if (!this._homography) return null;
    return this._homography.project(u, v);
  }

  // Warna bangunan berdasarkan ketinggian (blueprint palette)
  _colorByHeight(h) {
    if (h > 100) return 0x00d4ff; // cyan — high rise
    if (h > 30) return 0x0088cc; // biru — medium
    if (h > 10) return 0x005599; // biru gelap — low-mid
    return 0x003366; // navy — rendah
  }

  /**
   * Raycast untuk deteksi klik/tap pada bangunan
   * @returns building userData atau null
   */
  hitTest(screenX, screenY) {
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2(
      (screenX / this._frameW) * 2 - 1,
      -(screenY / this._frameH) * 2 + 1
    );
    raycaster.setFromCamera(mouse, this.camera);
    const objects = Array.from(this.buildings.values());
    const hits = raycaster.intersectObjects(objects, true);
    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj.parent && !obj.userData?.id) obj = obj.parent;
      return obj.userData;
    }
    return null;
  }
}
