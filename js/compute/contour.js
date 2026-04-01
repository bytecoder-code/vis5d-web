// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Contour line dispatch — sends slice data to contour worker, transforms results

import { WorkerPool } from './worker-pool.js';
import { createProjection } from '../data/projection.js';
import { createVerticalTransform } from '../data/vertical.js';
import { IS_MISSING } from '../core/constants.js';

let pool = null;

export function initContourCompute() {
    pool = new WorkerPool('js/compute/contour-worker.js', 1);
}

/**
 * Compute contour lines for a horizontal slice.
 * Returns array of { level, positions: Float32Array } in world coordinates.
 */
export async function computeHSliceContours(dataset, varIdx, time, level, numLevels = 8) {
    const header = dataset.header;
    const grid = dataset.getGrid(time, varIdx);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[varIdx];
    const lev = Math.max(0, Math.min(nl - 1, Math.round(level)));

    // Extract 2D slice
    const sliceData = new Float32Array(nr * nc);
    let sliceMin = Infinity, sliceMax = -Infinity;
    for (let r = 0; r < nr; r++) {
        for (let c = 0; c < nc; c++) {
            const val = grid[lev * nr * nc + r * nc + c];
            sliceData[r * nc + c] = val;
            if (!IS_MISSING(val)) {
                if (val < sliceMin) sliceMin = val;
                if (val > sliceMax) sliceMax = val;
            }
        }
    }

    if (sliceMin >= sliceMax) return [];

    const result = await pool.dispatch(
        {
            type: 'compute-contours',
            data: sliceData,
            width: nc, height: nr,
            minVal: sliceMin, maxVal: sliceMax,
            numLevels,
        },
        [sliceData.buffer],
    );

    // Transform contour segments from grid coords to world coords
    return transformContourSegments(result, header, lev);
}

/**
 * Compute contour lines for a vertical slice.
 */
export async function computeVSliceContours(dataset, varIdx, time, axis, position, numLevels = 8) {
    const header = dataset.header;
    const grid = dataset.getGrid(time, varIdx);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[varIdx];
    const pos = Math.round(position);

    const sliceW = axis === 'row' ? nc : nr;
    const sliceH = nl;
    const sliceData = new Float32Array(sliceW * sliceH);
    let sliceMin = Infinity, sliceMax = -Infinity;

    for (let l = 0; l < nl; l++) {
        for (let s = 0; s < sliceW; s++) {
            const r = axis === 'row' ? pos : s;
            const c = axis === 'row' ? s : pos;
            const val = grid[l * nr * nc + r * nc + c];
            sliceData[l * sliceW + s] = val;
            if (!IS_MISSING(val)) {
                if (val < sliceMin) sliceMin = val;
                if (val > sliceMax) sliceMax = val;
            }
        }
    }

    if (sliceMin >= sliceMax) return [];

    const result = await pool.dispatch(
        {
            type: 'compute-contours',
            data: sliceData,
            width: sliceW, height: sliceH,
            minVal: sliceMin, maxVal: sliceMax,
            numLevels,
        },
        [sliceData.buffer],
    );

    // Transform: the "rows" of the contour are levels, "cols" are spatial positions
    return transformVContourSegments(result, header, axis, pos);
}

function transformContourSegments(result, header, level) {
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

    const contours = [];
    for (const info of result.levelInfo) {
        const worldPositions = new Float32Array(info.count / 4 * 6);
        // Each segment is 4 floats: r1,c1,r2,c2 → 6 floats: x1,y1,z1,x2,y2,z2
        let wi = 0;
        for (let i = info.offset; i < info.offset + info.count; i += 4) {
            const r1 = result.segments[i], c1 = result.segments[i + 1];
            const r2 = result.segments[i + 2], c2 = result.segments[i + 3];
            const [x1, y1] = proj.gridToXY(r1, c1);
            const [x2, y2] = proj.gridToXY(r2, c2);
            worldPositions[wi++] = (x1 - xCenter) / maxRange * 2;
            worldPositions[wi++] = (y1 - yCenter) / maxRange * 2;
            worldPositions[wi++] = zNorm;
            worldPositions[wi++] = (x2 - xCenter) / maxRange * 2;
            worldPositions[wi++] = (y2 - yCenter) / maxRange * 2;
            worldPositions[wi++] = zNorm;
        }
        contours.push({ level: info.level, positions: worldPositions });
    }
    return contours;
}

function transformVContourSegments(result, header, axis, pos) {
    const nr = header.nr;
    const nc = header.nc;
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

    const contours = [];
    for (const info of result.levelInfo) {
        const worldPositions = new Float32Array(info.count / 4 * 6);
        let wi = 0;
        for (let i = info.offset; i < info.offset + info.count; i += 4) {
            // In vertical slice data: rows=levels, cols=spatial_index
            const l1 = result.segments[i], s1 = result.segments[i + 1];
            const l2 = result.segments[i + 2], s2 = result.segments[i + 3];

            const r1 = axis === 'row' ? pos : s1;
            const c1 = axis === 'row' ? s1 : pos;
            const r2 = axis === 'row' ? pos : s2;
            const c2 = axis === 'row' ? s2 : pos;

            const [x1, y1] = proj.gridToXY(r1, c1);
            const [x2, y2] = proj.gridToXY(r2, c2);
            const z1 = vert.levelToZ(l1);
            const z2 = vert.levelToZ(l2);

            worldPositions[wi++] = (x1 - xCenter) / maxRange * 2;
            worldPositions[wi++] = (y1 - yCenter) / maxRange * 2;
            worldPositions[wi++] = (z1 - zCenter) / maxRange * 2;
            worldPositions[wi++] = (x2 - xCenter) / maxRange * 2;
            worldPositions[wi++] = (y2 - yCenter) / maxRange * 2;
            worldPositions[wi++] = (z2 - zCenter) / maxRange * 2;
        }
        contours.push({ level: info.level, positions: worldPositions });
    }
    return contours;
}
