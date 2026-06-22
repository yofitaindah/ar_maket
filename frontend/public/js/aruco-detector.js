// ============================================================
// aruco-detector.js — Wrapper js-aruco2 (Pure JS, no OpenCV build needed)
// ============================================================
// Requires: aruco.js + svd.js + dictionaries/ARUCO_4X4_50.js
// loaded via <script> tags di index.html

import CONFIG from "./config.js";

export class ArucoDetector {
  constructor() {
    this.detector = null;
    this.ready = false;
    this._canvas = document.createElement("canvas");
    this._ctx = this._canvas.getContext("2d");
  }

  /**
   * Init detector — js-aruco2 sync, tidak perlu async
   * tapi kita wrap Promise agar API konsisten
   */
  async init() {
    return new Promise((resolve, reject) => {
      const check = () => {
        // AR global dari aruco.js
        if (typeof AR !== "undefined" && AR.Detector) {
          try {
            // ARUCO_4X4_50 dictionary sudah di-load via script tag
            this.detector = new AR.Detector({
              dictionaryName: CONFIG.ARUCO_DICT,
            });
            this.ready = true;
            console.log("[ArucoDetector] js-aruco2 ready ✓");
            resolve();
          } catch (e) {
            reject(e);
          }
        } else {
          setTimeout(check, 100);
        }
      };
      check();
    });
  }

  /**
   * Deteksi marker dari HTMLVideoElement
   * @returns {Array<{id, corners}>}
   */
  detect(videoEl) {
    if (!this.ready || !videoEl.videoWidth) return [];

    // Draw video frame ke canvas sementara
    this._canvas.width = videoEl.videoWidth;
    this._canvas.height = videoEl.videoHeight;
    this._ctx.drawImage(videoEl, 0, 0);

    const imageData = this._ctx.getImageData(
      0,
      0,
      this._canvas.width,
      this._canvas.height
    );

    // js-aruco2 detect()
    const raw = this.detector.detect(imageData);

    // Normalisasi ke format kita: {id, corners: [{x,y}, ...]}
    return raw.map((m) => ({
      id: m.id,
      corners: m.corners, // sudah [{x,y}] x4
    }));
  }
}

// ============================================================
// Homografi & coordinate utils (tidak berubah)
// ============================================================

export function computeHomography(detectedMarkers, videoWidth, videoHeight) {
  const idMap = {};
  for (const m of detectedMarkers) idMap[m.id] = m;

  const available = Object.keys(idMap).map(Number);
  if (available.length < CONFIG.MIN_MARKERS_REQUIRED) return null;

  const centerOf = (marker) => {
    const c = marker.corners;
    return {
      x: (c[0].x + c[1].x + c[2].x + c[3].x) / 4,
      y: (c[0].y + c[1].y + c[2].y + c[3].y) / 4,
    };
  };

  if (available.length >= 4 && idMap[0] && idMap[1] && idMap[2] && idMap[3]) {
    const srcPoints = [
      centerOf(idMap[0]), // TL
      centerOf(idMap[1]), // TR
      centerOf(idMap[2]), // BR
      centerOf(idMap[3]), // BL
    ];
    return {
      type: "full",
      srcPoints,
      project: makeProjectFn(srcPoints),
    };
  }

  return buildAffineFromPartial(idMap, centerOf);
}

function makeProjectFn(srcPoints) {
  const [tl, tr, br, bl] = srcPoints;
  return function project(u, v) {
    const x =
      (1 - u) * (1 - v) * tl.x +
      u * (1 - v) * tr.x +
      u * v * br.x +
      (1 - u) * v * bl.x;
    const y =
      (1 - u) * (1 - v) * tl.y +
      u * (1 - v) * tr.y +
      u * v * br.y +
      (1 - u) * v * bl.y;
    return { x, y };
  };
}

function buildAffineFromPartial(idMap, centerOf) {
  const corners_normalized = {
    0: { u: 0, v: 0 },
    1: { u: 1, v: 0 },
    2: { u: 1, v: 1 },
    3: { u: 0, v: 1 },
  };
  const known = [];
  for (const [id, marker] of Object.entries(idMap)) {
    known.push({ screen: centerOf(marker), norm: corners_normalized[id] });
  }
  if (known.length < 2) return null;

  const p0 = known[0],
    p1 = known[1];
  const du = p1.norm.u - p0.norm.u;
  const dv = p1.norm.v - p0.norm.v;
  const dx = p1.screen.x - p0.screen.x;
  const dy = p1.screen.y - p0.screen.y;
  const scale =
    Math.sqrt(dx * dx + dy * dy) / Math.sqrt(du * du + dv * dv + 1e-9);

  return {
    type: "affine",
    project(u, v) {
      const relU = u - p0.norm.u;
      const relV = v - p0.norm.v;
      return {
        x:
          p0.screen.x +
          relU * scale * (dx / (Math.abs(dx) + 1e-9)) * Math.abs(du + dv),
        y:
          p0.screen.y +
          relV * scale * (dy / (Math.abs(dy) + 1e-9)) * Math.abs(du + dv),
      };
    },
  };
}

export function gpsToNormalized(lng, lat) {
  const { minLng, maxLng, minLat, maxLat } = CONFIG.JAKARTA_BOUNDS;
  const u = (lng - minLng) / (maxLng - minLng);
  const v = (lat - minLat) / (maxLat - minLat);
  return { u, v };
}
