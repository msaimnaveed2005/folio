/**
 * Computes physically accurate 2D diagonal page-fold polygons, crease lines,
 * and flap rotation transforms for a realistic bound book spread.
 */

export function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}

/**
 * Compute default parabolic arc tip P(t) for click / keyboard page turns.
 * t spans [0..1]; canonical coordinates peel bottom-right (totalW, H) -> (0, H).
 */
export function tipAlongTurnArc(t, totalW, height) {
    const clampedT = Math.max(0, Math.min(1, t));
    const x = totalW * (1 - clampedT);
    const lift = Math.sin(Math.PI * clampedT) * Math.min(height * 0.2, (totalW * 0.5) * 0.28);
    const y = height - lift;
    return { x, y };
}

/**
 * Clamp interactive pointer tip so the bound center spine edge never detaches.
 */
export function clampInteractiveTip(dir, rawX, rawY, totalW, height) {
    const halfW = totalW / 2;
    const canonX = dir === "next" ? rawX : totalW - rawX;
    const px = Math.max(0, Math.min(totalW - 2, canonX));

    // Distance from bottom spine (halfW, height) to tip cannot exceed halfW
    const maxDyBySpine = Math.sqrt(Math.max(0, halfW * halfW - (px - halfW) * (px - halfW))) * 0.94;
    const maxDy = Math.min(maxDyBySpine, height * 0.44);
    const dy = Math.max(0, Math.min(maxDy, height - rawY));
    const py = height - dy;

    return {
        x: dir === "next" ? px : totalW - px,
        y: py,
    };
}

function toPolygonCss(points) {
    return `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ")})`;
}

/**
 * Solve diagonal fold geometry across a full open book spread [0..totalW, 0..height].
 */
export function computePageCurl({ dir, totalW, height, tipX, tipY }) {
    if (totalW <= 10 || height <= 10) return null;

    const halfW = totalW / 2;
    const canonPx = dir === "next" ? tipX : totalW - tipX;
    const py = Math.min(height, Math.max(height * 0.52, tipY));

    // Clamp tip horizontally & radially around spine bottom hinge
    const px = Math.max(0, Math.min(totalW, canonPx));
    const dx = totalW - px;
    const dy = height - py;

    if (Math.hypot(dx, dy) < 1.5) return null;

    const mx = (totalW + px) / 2;
    const my = (height + py) / 2;

    // Intersect perpendicular bisector (x - mx)*dx + (y - my)*dy = 0
    let bx = dy < 0.01 ? mx : mx - ((height - my) * dy) / dx;
    bx = Math.max(halfW, Math.min(totalW, bx));

    const tx = dy < 0.01 ? mx : mx + (my * dy) / dx;
    const hitsTop = tx <= totalW;

    let endX;
    let endY;
    let revealedCanon;
    let flapCanon;

    const angleRad = Math.atan2(height - py, bx - px);
    const angleDeg = (angleRad * 180) / Math.PI;

    if (hitsTop) {
        endX = Math.max(halfW, tx);
        endY = 0;

        // Top-left corner of turned-over page rotated cleanly around bottom-left tip (px, py)
        const topTipX = px + height * Math.sin(angleRad);
        const topTipY = py - height * Math.cos(angleRad);

        revealedCanon = [
            [bx, height],
            [endX, 0],
            [totalW, 0],
            [totalW, height],
        ];
        flapCanon = [
            [px, py],
            [bx, height],
            [endX, 0],
            [topTipX, topTipY],
        ];
    } else {
        const ry = my - ((totalW - mx) * dx) / dy;
        endX = totalW;
        endY = Math.max(0, Math.min(height - 1, ry));

        revealedCanon = [
            [bx, height],
            [totalW, endY],
            [totalW, height],
        ];
        flapCanon = [
            [px, py],
            [bx, height],
            [totalW, endY],
        ];
    }

    // Crease vector & outward unit normal (pointing toward the corner being uncovered)
    const creaseX = endX - bx;
    const creaseY = endY - height;
    const creaseLen = Math.hypot(creaseX, creaseY) || 1;
    // Perpendicular vector pointing toward (totalW, height) / peeled corner
    let nx = -creaseY / creaseLen;
    let ny = creaseX / creaseLen;
    if (nx < 0) {
        nx = -nx;
        ny = -ny;
    }

    const midCreaseX = (bx + endX) / 2;
    const midCreaseY = (height + endY) / 2;
    const shadowDepth = Math.min(48, Math.max(18, Math.hypot(totalW - px, dy) * 0.09));
    const ridgeDepth = Math.min(34, Math.max(12, Math.hypot(totalW - px, dy) * 0.06));

    const mapX = (x) => (dir === "next" ? x : totalW - x);

    const revealedPoints = revealedCanon.map(([x, y]) => [mapX(x), y]);
    const flapPoints = flapCanon.map(([x, y]) => [mapX(x), y]);

    const realNx = dir === "next" ? nx : -nx;
    const realMidX = mapX(midCreaseX);

    // Flap page transform anchors bottom corner of the turned sheet to (tipX, tipY)
    const realTipX = mapX(px);
    const flapTransform =
        dir === "next"
            ? `translate(${realTipX.toFixed(2)}px, ${(py - height).toFixed(2)}px) rotate(${angleDeg.toFixed(3)}deg)`
            : `translate(${(realTipX - halfW).toFixed(2)}px, ${(py - height).toFixed(2)}px) rotate(${(-angleDeg).toFixed(3)}deg)`;

    return {
        dir,
        revealedClip: toPolygonCss(revealedPoints),
        flapClip: toPolygonCss(flapPoints),
        revealedPoints,
        flapPoints,
        flapTransform,
        flapOrigin: dir === "next" ? "0% 100%" : "100% 100%",
        // Crease endpoints and perpendicular vectors for realistic curl shadows/highlights
        underShadowGrad: {
            x1: realMidX,
            y1: midCreaseY,
            x2: realMidX + realNx * shadowDepth,
            y2: midCreaseY + ny * shadowDepth,
        },
        flapHighlightGrad: {
            x1: realMidX,
            y1: midCreaseY,
            x2: realMidX - realNx * ridgeDepth,
            y2: midCreaseY - ny * ridgeDepth,
        },
    };
}
