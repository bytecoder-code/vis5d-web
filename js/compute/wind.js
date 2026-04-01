// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Wind visualization — computes wind vectors, barbs, and streamlines on horizontal slices

import { createProjection } from '../data/projection.js';
import { createVerticalTransform } from '../data/vertical.js';
import { IS_MISSING } from '../core/constants.js';

/**
 * Compute wind vectors on a horizontal slice.
 * Returns Float32Array of line segments [x1,y1,z1, x2,y2,z2, ...] for arrows.
 */
export function computeWindVectors(dataset, uVar, vVar, time, level, density, scale) {
    const header = dataset.header;
    const uGrid = dataset.getGrid(time, uVar);
    const vGrid = dataset.getGrid(time, vVar);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[uVar];
    const lev = Math.max(0, Math.min(nl - 1, Math.round(level)));

    const { toWorld, zNorm } = getTransform(header, lev);
    const step = Math.max(1, Math.round(1 / density));

    const shafts = [];
    const heads = [];

    for (let r = 0; r < nr; r += step) {
        for (let c = 0; c < nc; c += step) {
            const u = uGrid[lev * nr * nc + r * nc + c];
            const v = vGrid[lev * nr * nc + r * nc + c];
            if (IS_MISSING(u) || IS_MISSING(v)) continue;

            const [x0, y0] = toWorld(r, c);
            // Scale: convert wind magnitude to visual length
            const mag = Math.sqrt(u * u + v * v);
            if (mag < 1e-6) continue;

            const dx = u / mag * scale * mag;
            const dy = v / mag * scale * mag;
            const x1 = x0 + dx;
            const y1 = y0 + dy;

            // Shaft
            shafts.push(x0, y0, zNorm, x1, y1, zNorm);

            // Arrowhead (two small lines)
            const headLen = scale * mag * 0.25;
            const ax = -dx / mag, ay = -dy / mag; // reverse direction
            const px = -ay, py = ax; // perpendicular
            const hx1 = x1 + (ax + px * 0.4) * headLen;
            const hy1 = y1 + (ay + py * 0.4) * headLen;
            const hx2 = x1 + (ax - px * 0.4) * headLen;
            const hy2 = y1 + (ay - py * 0.4) * headLen;

            heads.push(x1, y1, zNorm, hx1, hy1, zNorm);
            heads.push(x1, y1, zNorm, hx2, hy2, zNorm);
        }
    }

    return new Float32Array([...shafts, ...heads]);
}

/**
 * Compute wind barbs on a horizontal slice.
 * Uses meteorological convention: half barb = 5 kt, full barb = 10 kt, flag = 50 kt.
 * Input wind values are assumed to be in m/s (converted to knots internally).
 */
export function computeWindBarbs(dataset, uVar, vVar, time, level, density, scale) {
    const header = dataset.header;
    const uGrid = dataset.getGrid(time, uVar);
    const vGrid = dataset.getGrid(time, vVar);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[uVar];
    const lev = Math.max(0, Math.min(nl - 1, Math.round(level)));

    const { toWorld, zNorm } = getTransform(header, lev);
    const step = Math.max(1, Math.round(1 / density));
    const lines = [];

    for (let r = 0; r < nr; r += step) {
        for (let c = 0; c < nc; c += step) {
            const u = uGrid[lev * nr * nc + r * nc + c];
            const v = vGrid[lev * nr * nc + r * nc + c];
            if (IS_MISSING(u) || IS_MISSING(v)) continue;

            const mag = Math.sqrt(u * u + v * v);
            if (mag < 0.5) continue; // calm

            const [x0, y0] = toWorld(r, c);
            // Direction the wind is coming FROM
            const dx = -u / mag;
            const dy = -v / mag;
            const px = -dy; // perpendicular
            const py = dx;

            const staffLen = scale * 1.5;
            const x1 = x0 + dx * staffLen;
            const y1 = y0 + dy * staffLen;

            // Staff line
            lines.push(x0, y0, zNorm, x1, y1, zNorm);

            // Barbs along the staff
            let knots = mag * 1.94384; // m/s to knots
            let barbPos = 0.9; // start near tip
            const barbLen = scale * 0.6;
            const barbStep = 0.15;

            // Flags (50 kt triangles)
            while (knots >= 50 && barbPos > 0.1) {
                const bx = x0 + dx * staffLen * barbPos;
                const by = y0 + dy * staffLen * barbPos;
                const bx2 = x0 + dx * staffLen * (barbPos - barbStep);
                const by2 = y0 + dy * staffLen * (barbPos - barbStep);
                const tx = (bx + bx2) / 2 + px * barbLen;
                const ty = (by + by2) / 2 + py * barbLen;
                lines.push(bx, by, zNorm, tx, ty, zNorm);
                lines.push(tx, ty, zNorm, bx2, by2, zNorm);
                knots -= 50;
                barbPos -= barbStep * 1.5;
            }

            // Full barbs (10 kt)
            while (knots >= 10 && barbPos > 0.05) {
                const bx = x0 + dx * staffLen * barbPos;
                const by = y0 + dy * staffLen * barbPos;
                lines.push(bx, by, zNorm, bx + px * barbLen, by + py * barbLen, zNorm);
                knots -= 10;
                barbPos -= barbStep;
            }

            // Half barb (5 kt)
            if (knots >= 5 && barbPos > 0.05) {
                const bx = x0 + dx * staffLen * barbPos;
                const by = y0 + dy * staffLen * barbPos;
                lines.push(bx, by, zNorm, bx + px * barbLen * 0.5, by + py * barbLen * 0.5, zNorm);
            }
        }
    }

    return new Float32Array(lines);
}

/**
 * Compute streamlines on a horizontal slice using Euler integration.
 */
export function computeStreamlines(dataset, uVar, vVar, time, level, numSeeds, scale) {
    const header = dataset.header;
    const uGrid = dataset.getGrid(time, uVar);
    const vGrid = dataset.getGrid(time, vVar);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[uVar];
    const lev = Math.max(0, Math.min(nl - 1, Math.round(level)));

    const { toWorld, zNorm } = getTransform(header, lev);

    function sampleWind(r, c) {
        // Bilinear interpolation
        const r0 = Math.floor(r), c0 = Math.floor(c);
        const r1 = Math.min(r0 + 1, nr - 1), c1 = Math.min(c0 + 1, nc - 1);
        const fr = r - r0, fc = c - c0;

        const idx = (rr, cc) => lev * nr * nc + rr * nc + cc;
        const u00 = uGrid[idx(r0, c0)], u10 = uGrid[idx(r1, c0)];
        const u01 = uGrid[idx(r0, c1)], u11 = uGrid[idx(r1, c1)];
        const v00 = vGrid[idx(r0, c0)], v10 = vGrid[idx(r1, c0)];
        const v01 = vGrid[idx(r0, c1)], v11 = vGrid[idx(r1, c1)];

        if (IS_MISSING(u00) || IS_MISSING(u10) || IS_MISSING(u01) || IS_MISSING(u11)) return null;
        if (IS_MISSING(v00) || IS_MISSING(v10) || IS_MISSING(v01) || IS_MISSING(v11)) return null;

        const u = u00 * (1 - fr) * (1 - fc) + u10 * fr * (1 - fc) +
                  u01 * (1 - fr) * fc + u11 * fr * fc;
        const v = v00 * (1 - fr) * (1 - fc) + v10 * fr * (1 - fc) +
                  v01 * (1 - fr) * fc + v11 * fr * fc;
        return [u, v];
    }

    const lines = [];
    const maxSteps = 200;
    const dt = 0.3; // step size in grid units

    // Evenly distributed seed points
    const sqrtN = Math.ceil(Math.sqrt(numSeeds));
    for (let si = 0; si < sqrtN; si++) {
        for (let sj = 0; sj < sqrtN; sj++) {
            let cr = (si + 0.5) / sqrtN * (nr - 1);
            let cc = (sj + 0.5) / sqrtN * (nc - 1);

            for (let step = 0; step < maxSteps; step++) {
                const wind = sampleWind(cr, cc);
                if (!wind) break;

                const [u, v] = wind;
                const mag = Math.sqrt(u * u + v * v);
                if (mag < 0.01) break;

                const [x0, y0] = toWorld(cr, cc);
                const nr2 = cr + v * dt / mag; // row ~ lat ~ v
                const nc2 = cc + u * dt / mag; // col ~ lon ~ u

                if (nr2 < 0 || nr2 >= nr - 1 || nc2 < 0 || nc2 >= nc - 1) break;

                const [x1, y1] = toWorld(nr2, nc2);
                lines.push(x0, y0, zNorm, x1, y1, zNorm);

                cr = nr2;
                cc = nc2;
            }
        }
    }

    return new Float32Array(lines);
}

// Helper: get coordinate transform for a horizontal level
function getTransform(header, level) {
    const proj = createProjection(header);
    const vert = createVerticalTransform(header);
    const norm = proj.getNormalizationParams();
    const [zMin, zMax] = vert.getZRange();
    const xRange = norm.xMax - norm.xMin || 1;
    const yRange = norm.yMax - norm.yMin || 1;
    const zRange = zMax - zMin || 1;
    const maxRange = Math.max(xRange, yRange, zRange);
    const xCenter = (norm.xMin + norm.xMax) / 2;
    const yCenter = (norm.yMin + norm.yMax) / 2;
    const zCenter = (zMin + zMax) / 2;

    const z = vert.levelToZ(level);
    const zNorm = (z - zCenter) / maxRange * 2;

    function toWorld(r, c) {
        const [x, y] = proj.gridToXY(r, c);
        return [
            (x - xCenter) / maxRange * 2,
            (y - yCenter) / maxRange * 2,
        ];
    }

    return { toWorld, zNorm };
}
