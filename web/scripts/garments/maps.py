"""Builds seed/garments/{category}.png from the white product picture and its cut-out.
Channels: R = fabric shading with the print removed, G = garment, B = print.
Usage: python3 maps.py <folder with {category}.png and {category}-mask.png> <output folder>
(m.swift makes the cut-outs with macOS Vision.) Only needed again if a product picture changes."""
import sys, cv2, numpy as np
src, out = sys.argv[1:3]
RECT = {"t-shirts": (381, 325, 820, 756), "hoodies": (426, 362, 775, 691)}
# The grey house on the cap is too close to the fabric in tone to find by brightness.
HOUSE = [(345,985),(350,640),(800,287),(972,440),(975,267),(1112,272),(1106,550),(1218,660),(1203,1043)]
CORD = [(698,718),(720,716),(748,836),(758,852),(752,872),(750,912),(738,912),(734,874),(722,858),(724,842)]
for c in ["t-shirts", "hoodies", "caps"]:
    img = cv2.imread(f"{src}/{c}.png"); g = cv2.imread(f"{src}/{c}-mask.png", 0)
    # The cut-out has stepped edges: round them off, then bring back a crisp, slightly wider outline.
    g = np.clip((cv2.GaussianBlur(g.astype(np.float32), (0, 0), 4) / 255 - 0.40) * 5 + 0.5, 0, 1)
    g = (g * 255).astype(np.uint8)
    L = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY); pr = np.zeros_like(L)
    if c in RECT:
        x0, y0, x1, y1 = RECT[c]; pr[y0:y1, x0:x1] = 255
        # The sky between the top roofs is fabric, not ink.
        lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(int)
        light = ((L > 222) & (abs(lab[..., 2] - 128) < 12)).astype(np.uint8)
        light[:y0] = 0; light[y0:y0+2, x0:x1] = 1; light[y1:] = 0; light[:, :x0] = 0; light[:, x1:] = 0
        n, cc = cv2.connectedComponents(light, connectivity=4)
        sky = (cc == cc[y0, x0+1]); sky[y0 + (y1-y0)//5:] = False
        pr[sky] = 0
        if c == "hoodies":
            pts = np.array([[round(x/2+360), round((y-600)/2+300)] for x, y in CORD])
            cv2.fillPoly(pr, [pts], 0)
        hole = np.zeros_like(L); hole[y0-6:y1+6, x0-6:x1+6] = 255
    else:
        box = np.zeros_like(L); box[425:630, 335:815] = 1
        ink = ((L < 140) & (box > 0)).astype(np.uint8)
        ink = cv2.morphologyEx(ink, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        cs, _ = cv2.findContours(ink, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(pr, [k for k in cs if cv2.contourArea(k) > 1500], -1, 255, -1)
        cv2.fillPoly(pr, [np.array([[round(x/5+560), round(y/5+410)] for x, y in HOUSE])], 255)
        hole = cv2.dilate(pr, np.ones((13, 13), np.uint8))
    small = cv2.resize(L, (300, 300), interpolation=cv2.INTER_AREA)
    sh = cv2.resize(cv2.dilate(hole, np.ones((5, 5), np.uint8)), (300, 300), interpolation=cv2.INTER_NEAREST)
    fill = cv2.resize(cv2.GaussianBlur(cv2.inpaint(small, sh, 5, cv2.INPAINT_NS), (0, 0), 5), (1200, 1200), interpolation=cv2.INTER_CUBIC).astype(float)
    a = cv2.GaussianBlur(hole, (0, 0), 4).astype(float) / 255; a = np.where(hole > 0, 1, a)
    plain = L * (1-a) + fill * a
    if c == "hoodies":  # keep the cord's own shading where it hangs over the print
        m = np.zeros_like(L); cv2.fillPoly(m, [pts], 255); m = cv2.GaussianBlur(m, (3, 3), 0) / 255
        cord = np.maximum(L, plain - 14) * m + plain * (1-m)
    else: cord = plain
    v = plain[g > 250]; lo, hi = np.percentile(v, [1, 99]); print(c, lo, hi)
    s = np.clip((cord - lo) / (hi - lo) * 215 + 20, 0, 255).astype(np.uint8)
    pr = np.minimum(cv2.GaussianBlur(pr, (3, 3), 0), g)
    cv2.imwrite(f"{out}/{c}.png", cv2.merge([pr, g, s]), [cv2.IMWRITE_PNG_COMPRESSION, 9])
