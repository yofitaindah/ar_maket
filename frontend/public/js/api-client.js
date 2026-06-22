// ============================================================
// api-client.js — Komunikasi dengan Backend FastAPI
// ============================================================

import CONFIG from "./config.js";

export class ApiClient {
  constructor() {
    this.baseUrl = CONFIG.API_BASE_URL;
    this._cache  = new Map();   // simple in-memory cache
    this._pendingRequest = null;
    this._lastBbox = null;
  }

  /**
   * Fetch bangunan dalam bounding box.
   * Hanya request baru jika bbox berubah cukup signifikan.
   *
   * @param {Object} bbox - {minLng, maxLng, minLat, maxLat}
   * @returns {Promise<Array>} buildings
   */
  async fetchBuildings(bbox) {
    const key = this._bboxKey(bbox);

    // Cache hit
    if (this._cache.has(key)) {
      return this._cache.get(key);
    }

    // Batalkan request sebelumnya jika masih pending
    if (this._pendingRequest) {
      this._pendingRequest.abort();
    }

    const controller = new AbortController();
    this._pendingRequest = controller;

    try {
      const params = new URLSearchParams({
        min_lng: bbox.minLng,
        max_lng: bbox.maxLng,
        min_lat: bbox.minLat,
        max_lat: bbox.maxLat,
        limit:   CONFIG.MAX_BUILDINGS_RENDER,
      });

      const resp = await fetch(`${this.baseUrl}/api/buildings?${params}`, {
        signal: controller.signal,
        headers: { "Accept": "application/json" },
      });

      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();

      this._cache.set(key, data.buildings);
      this._pendingRequest = null;
      return data.buildings;

    } catch (err) {
      if (err.name === "AbortError") return [];
      console.error("[ApiClient] fetchBuildings error:", err);
      return [];
    }
  }

  /**
   * Fetch detail satu bangunan (untuk popup info)
   * @param {string} buildingId
   */
  async fetchBuildingDetail(buildingId) {
    const cacheKey = `detail:${buildingId}`;
    if (this._cache.has(cacheKey)) return this._cache.get(cacheKey);

    try {
      const resp = await fetch(`${this.baseUrl}/api/buildings/${buildingId}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      this._cache.set(cacheKey, data);
      return data;
    } catch (err) {
      console.error("[ApiClient] fetchBuildingDetail error:", err);
      return null;
    }
  }

  /**
   * Ping backend untuk cek koneksi
   */
  async ping() {
    try {
      const resp = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(3000) });
      return resp.ok;
    } catch {
      return false;
    }
  }

  _bboxKey(bbox) {
    // Round ke 4 desimal (~11m precision) untuk cache
    const r = (n) => Math.round(n * 1000) / 1000;
    return `${r(bbox.minLng)},${r(bbox.maxLng)},${r(bbox.minLat)},${r(bbox.maxLat)}`;
  }

  clearCache() {
    this._cache.clear();
  }
}

// ============================================================
// coordinate-utils.js — Helper koordinat
// ============================================================

/**
 * Dari posisi 4 marker di layar + dimensi frame,
 * hitung visible bbox di koordinat GPS
 *
 * @param {Object} homography - hasil computeHomography
 * @param {Object} jakartaBounds - CONFIG.JAKARTA_BOUNDS
 */
export function visibleBboxFromHomography(homography, jakartaBounds) {
  if (!homography) return jakartaBounds;

  // Kita minta semua bangunan dalam bounds Jakarta saja
  // Backend yang filter spasial
  return jakartaBounds;
}

/**
 * Expand bbox dengan padding (untuk preload bangunan sekitar)
 */
export function expandBbox(bbox, paddingDeg = 0.005) {
  return {
    minLng: bbox.minLng - paddingDeg,
    maxLng: bbox.maxLng + paddingDeg,
    minLat: bbox.minLat - paddingDeg,
    maxLat: bbox.maxLat + paddingDeg,
  };
}
