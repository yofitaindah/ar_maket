#!/usr/bin/env python3
"""
generate_markers.py — Generate ArUco marker images untuk dicetak

Usage:
    pip install opencv-contrib-python
    python generate_markers.py

Output: /frontend/public/markers/marker_0.png ... marker_3.png
"""
import cv2
import os
import numpy as np

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "frontend", "public", "markers")
os.makedirs(OUTPUT_DIR, exist_ok=True)

DICT_ID = cv2.aruco.DICT_4X4_50
MARKER_SIZE_PX = 500    # resolusi gambar (pixels)
BORDER_BITS = 1          # border marker (1 = standar)
PADDING_PX = 100         # putih sekitar marker (untuk deteksi lebih mudah)

LABELS = {0: "TL - Kiri Atas", 1: "TR - Kanan Atas", 2: "BR - Kanan Bawah", 3: "BL - Kiri Bawah"}

aruco_dict = cv2.aruco.getPredefinedDictionary(DICT_ID)

for marker_id in range(4):
    # Generate marker
    marker_img = cv2.aruco.generateImageMarker(aruco_dict, marker_id, MARKER_SIZE_PX, borderBits=BORDER_BITS)
    
    # Tambah padding putih
    padded = cv2.copyMakeBorder(
        marker_img,
        PADDING_PX, PADDING_PX, PADDING_PX, PADDING_PX,
        cv2.BORDER_CONSTANT, value=255
    )
    
    # Tambah label teks
    total_h = padded.shape[0] + 60
    canvas = np.ones((total_h, padded.shape[1]), dtype=np.uint8) * 255
    canvas[:padded.shape[0], :] = padded
    
    label = f"ID {marker_id} — {LABELS[marker_id]}"
    font = cv2.FONT_HERSHEY_SIMPLEX
    text_size = cv2.getTextSize(label, font, 0.7, 2)[0]
    text_x = (canvas.shape[1] - text_size[0]) // 2
    cv2.putText(canvas, label, (text_x, total_h - 20), font, 0.7, 0, 2)
    
    # Simpan
    fname = os.path.join(OUTPUT_DIR, f"marker_{marker_id}.png")
    cv2.imwrite(fname, canvas)
    print(f"✓ Saved {fname} ({canvas.shape[1]}×{canvas.shape[0]}px)")

print(f"\nSelesai! Print marker minimal ukuran 10×10 cm.")
print(f"Tempel di sudut meja maket sesuai label ID.")
