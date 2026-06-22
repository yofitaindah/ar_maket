// ============================================================
// app.js — Main AR Controller
// ============================================================

import CONFIG from "./config.js";
import { ArucoDetector, computeHomography } from "./aruco-detector.js";
import { BuildingRenderer } from "./building-renderer.js";
import { ApiClient, visibleBboxFromHomography } from "./api-client.js";

class ARApp {
  constructor() {
    this.video = document.getElementById("camera-feed");
    this.overlay = document.getElementById("ar-overlay");
    this.debugCanvas = document.getElementById("debug-canvas");
    this.statusEl = document.getElementById("status-text");
    this.markerHUD = document.getElementById("marker-hud");
    this.infoPanel = document.getElementById("info-panel");
    this.loadingEl = document.getElementById("loading");

    this.detector = new ArucoDetector();
    this.renderer = new BuildingRenderer(this.overlay);
    this.api = new ApiClient();

    this._running = false;
    this._lastDetect = 0;
    this._frameLoop = null;
    this._buildingsFetched = false;
    this._currentHomography = null;
    this._activeMarkerCount = 0;
  }

  async start() {
    this._setStatus("Memuat OpenCV...", "loading");

    // Init OpenCV / ArUco
    await this.detector.init();
    this._setStatus("OpenCV siap. Membuka kamera...", "loading");

    // Buka kamera
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      this.video.srcObject = stream;
      await new Promise((r) =>
        this.video.addEventListener("loadedmetadata", r, { once: true })
      );
      await this.video.play();
    } catch (err) {
      this._setStatus("❌ Gagal buka kamera: " + err.message, "error");
      return;
    }

    const W = this.video.videoWidth;
    const H = this.video.videoHeight;

    // Init Three.js renderer
    this.renderer.init(W, H);

    // Resize overlay
    this.overlay.width = W;
    this.overlay.height = H;
    this.debugCanvas.width = W;
    this.debugCanvas.height = H;

    // Ping backend
    const backendOk = await this.api.ping();
    if (!backendOk) {
      this._setStatus("⚠️ Backend offline — mode demo", "warning");
    }

    // Tap / click handler untuk info bangunan
    this.overlay.addEventListener("click", (e) => this._onTap(e));

    this._running = true;
    document.getElementById("loading").style.display = "none";
    this._setStatus("Arahkan kamera ke maket Jakarta", "info");

    this._frameLoop = requestAnimationFrame(() => this._loop());
  }

  async _loop() {
    if (!this._running) return;

    const now = performance.now();

    // ArUco detection setiap N ms (tidak perlu setiap frame)
    if (now - this._lastDetect > CONFIG.DETECTION_INTERVAL_MS) {
      this._lastDetect = now;
      await this._detect();
    }

    // Update posisi 3D (setiap frame agar smooth)
    this.renderer.updatePositions();
    this.renderer.render();

    this._frameLoop = requestAnimationFrame(() => this._loop());
  }

  async _detect() {
    const markers = this.detector.detect(this.video);
    this._activeMarkerCount = markers.length;
    this._drawDebugMarkers(markers);
    this._updateMarkerHUD(markers);

    if (markers.length < CONFIG.MIN_MARKERS_REQUIRED) {
      this._setStatus(
        `Deteksi ${markers.length}/${CONFIG.MIN_MARKERS_REQUIRED} marker...`,
        "scanning"
      );
      this._currentHomography = null;
      this.renderer.setHomography(null);
      return;
    }

    // Hitung homografi
    const homography = computeHomography(
      markers,
      this.video.videoWidth,
      this.video.videoHeight
    );
    if (!homography) return;

    this._currentHomography = homography;
    this.renderer.setHomography(homography);

    this._setStatus(
      `✓ ${markers.length} marker terdeteksi — AR aktif`,
      "active"
    );

    // Fetch bangunan (hanya sekali atau saat bbox berubah)
    if (!this._buildingsFetched) {
      this._buildingsFetched = true;
      const bbox = visibleBboxFromHomography(homography, CONFIG.JAKARTA_BOUNDS);
      const buildings = await this.api.fetchBuildings(bbox);

      // DEBUG PANEL — hapus setelah testing selesai
      const pingOk = await this.api.ping();
      document.getElementById("_dbg")?.remove();
      const dbg = document.createElement("div");
      dbg.id = "_dbg";
      dbg.style.cssText =
        "position:fixed;bottom:80px;left:8px;right:8px;background:rgba(0,0,0,0.9);color:#00ff88;padding:10px;border-radius:8px;font-size:11px;z-index:9999;font-family:monospace;word-break:break-all;border:1px solid #00ff88";
      dbg.innerHTML = `
        <b style="color:#00d4ff">🔍 AR DEBUG</b><br>
        <b>API URL:</b> ${this.api.baseUrl}<br>
        <b>Backend:</b> ${pingOk ? "✅ Online" : "❌ GAGAL — cek IP/CORS"}<br>
        <b>Buildings:</b> ${buildings.length}<br>
        <b>Bbox:</b> ${JSON.stringify(bbox)}<br>
        <button onclick="document.getElementById('_dbg').remove()" style="margin-top:6px;padding:4px 10px;background:#333;color:#fff;border:none;border-radius:4px;cursor:pointer">Tutup</button>
      `;
      document.body.appendChild(dbg);

      if (buildings.length > 0) {
        await this.renderer.addBuildings(buildings);
        this._setStatus(`✓ ${buildings.length} bangunan dimuat`, "active");
      } else {
        this._setStatus("⚠️ Tidak ada data bangunan ditemukan", "warning");
      }
    }
  }

  async _onTap(e) {
    const rect = this.overlay.getBoundingClientRect();
    const scaleX = this.overlay.width / rect.width;
    const scaleY = this.overlay.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const building = this.renderer.hitTest(x, y);
    if (building) {
      this._showInfoPanel(building);
    } else {
      this._hideInfoPanel();
    }
  }

  _showInfoPanel(building) {
    const panel = this.infoPanel;
    panel.innerHTML = `
      <div class="info-header">
        <span class="info-icon">🏢</span>
        <button class="info-close" onclick="app.hideInfo()">✕</button>
      </div>
      <h3>${building.name || "Bangunan"}</h3>
      <div class="info-grid">
        <span class="label">Tinggi</span><span>${
          building.height_m?.toFixed(1) || "—"
        } m</span>
        <span class="label">Fungsi</span><span>${
          building.function || "—"
        }</span>
        <span class="label">Lantai</span><span>${building.floors || "—"}</span>
        <span class="label">ID CityJSON</span><span class="mono">${
          building.cityjson_id || building.id
        }</span>
        <span class="label">Koordinat</span><span class="mono">${building.lng?.toFixed(
          5
        )}, ${building.lat?.toFixed(5)}</span>
      </div>
    `;
    panel.classList.add("visible");

    // Auto-hide
    clearTimeout(this._infoPanelTimer);
    this._infoPanelTimer = setTimeout(
      () => this._hideInfoPanel(),
      CONFIG.POPUP_DISPLAY_MS
    );
  }

  _hideInfoPanel() {
    this.infoPanel.classList.remove("visible");
  }

  _drawDebugMarkers(markers) {
    const ctx = this.debugCanvas.getContext("2d");
    ctx.clearRect(0, 0, this.debugCanvas.width, this.debugCanvas.height);

    const colors = { 0: "#ff3b30", 1: "#34c759", 2: "#007aff", 3: "#ff9500" };
    const labels = { 0: "TL", 1: "TR", 2: "BR", 3: "BL" };

    for (const m of markers) {
      const c = m.corners;
      const color = colors[m.id] || "#fff";

      ctx.beginPath();
      ctx.moveTo(c[0].x, c[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(c[i].x, c[i].y);
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Label ID
      const cx = (c[0].x + c[2].x) / 2;
      const cy = (c[0].y + c[2].y) / 2;
      ctx.fillStyle = color;
      ctx.font = "bold 16px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${m.id} ${labels[m.id] || ""}`, cx, cy);
    }
  }

  _updateMarkerHUD(markers) {
    const ids = markers.map((m) => m.id);
    const corners = { 0: "TL", 1: "TR", 2: "BR", 3: "BL" };
    let html = "";
    for (let id = 0; id < 4; id++) {
      const found = ids.includes(id);
      html += `<div class="marker-dot ${found ? "found" : "missing"}">${
        corners[id]
      }</div>`;
    }
    this.markerHUD.innerHTML = html;
  }

  _setStatus(msg, type = "info") {
    this.statusEl.textContent = msg;
    this.statusEl.className = `status-text status-${type}`;
  }

  stop() {
    this._running = false;
    cancelAnimationFrame(this._frameLoop);
    if (this.video.srcObject) {
      this.video.srcObject.getTracks().forEach((t) => t.stop());
    }
  }

  hideInfo() {
    this._hideInfoPanel();
  }
}

// Init global
let app;
window.addEventListener("DOMContentLoaded", async () => {
  app = new ARApp();
  window.app = app;
  await app.start();
});
