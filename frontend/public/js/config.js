// ============================================================
// config.js — Konfigurasi utama AR Maket Jakarta
// ============================================================

const CONFIG = {
  // --- API Backend ---
  API_BASE_URL:
    window.location.hostname === "localhost"
      ? "http://localhost:8000"
      : "http://172.16.2.221:8000", // ganti dengan URL Railway kamu

  // --- ArUco Marker ---
  ARUCO_DICT: "ARUCO_4X4_1000",
  MARKER_IDS: {
    TOP_LEFT: 0,
    TOP_RIGHT: 1,
    BOTTOM_RIGHT: 2,
    BOTTOM_LEFT: 3,
  },

  // --- Koordinat Real-World Jakarta (WGS84) ---
  // Batas DKI Jakarta yang direpresentasikan di maket
  JAKARTA_BOUNDS: {
    minLng: 106.6837,
    maxLng: 107.0081,
    minLat: -6.3728,
    maxLat: -6.0891,
  },

  // --- Dimensi Fisik Maket (meter) ---
  // Sesuaikan setelah mengukur maket sesungguhnya
  TABLE_WIDTH_M: 4.0,
  TABLE_HEIGHT_M: 4.0,

  // --- Marker Size (meter, untuk pose estimation) ---
  MARKER_SIZE_M: 0.1, // 12cm × 12cm printed marker

  // --- Rendering ---
  MAX_BUILDINGS_RENDER: 200, // max bangunan di-render sekaligus
  BUILDING_SCALE: 1.0, // scale factor 3D model
  LOD_NEAR_THRESHOLD: 0.5, // meter — full detail
  LOD_FAR_THRESHOLD: 1.5, // meter — simplified

  // --- Kamera ---
  // Intrinsic kamera (perlu kalibrasi untuk akurasi terbaik)
  // Default estimasi untuk smartphone typical
  CAMERA_FOV_DEG: 60,
  FOCAL_LENGTH_SCALE: 1.0,

  // --- UI ---
  DETECTION_INTERVAL_MS: 100, // ArUco detection setiap N ms
  POPUP_DISPLAY_MS: 5000, // durasi info popup bangunan
  MIN_MARKERS_REQUIRED: 2, // minimal marker terdeteksi untuk AR aktif
};

export default CONFIG;
