// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Slice extraction — generates geometry and data textures for horizontal and vertical slices

import { createProjection } from '../data/projection.js';
import { createVerticalTransform } from '../data/vertical.js';
import { scalarToIndex } from './colormap.js';
import { IS_MISSING } from '../core/constants.js';

/**
 * Extract a horizontal slice at a given grid level.
 * Returns geometry (positions, texCoords, indices) and a data texture.
 */
export function extractHorizontalSlice(dataset, varIdx, time, level) {
    const header = dataset.header;
    const grid = dataset.getGrid(time, varIdx);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[varIdx];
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

    // Clamp level
    const lev = Math.max(0, Math.min(nl - 1, Math.round(level)));
    const z = vert.levelToZ(lev);
    const zNorm = (z - zCenter) / maxRange * 2;

    // Build quad mesh: nr x nc vertices
    const positions = new Float32Array(nr * nc * 3);
    const texCoords = new Float32Array(nr * nc * 2);
    const dataPixels = new Uint8Array(nr * nc);

    // Find data range for this slice
    let sliceMin = Infinity, sliceMax = -Infinity;
    for (let r = 0; r < nr; r++) {
        for (let c = 0; c < nc; c++) {
            const val = grid[lev * nr * nc + r * nc + c];
            if (!IS_MISSING(val)) {
                if (val < sliceMin) sliceMin = val;
                if (val > sliceMax) sliceMax = val;
            }
        }
    }

    for (let r = 0; r < nr; r++) {
        for (let c = 0; c < nc; c++) {
            const idx = r * nc + c;
            const [x, y] = proj.gridToXY(r, c);
            positions[idx * 3] = (x - xCenter) / maxRange * 2;
            positions[idx * 3 + 1] = (y - yCenter) / maxRange * 2;
            positions[idx * 3 + 2] = zNorm;

            texCoords[idx * 2] = c / (nc - 1);
            texCoords[idx * 2 + 1] = r / (nr - 1);

            const val = grid[lev * nr * nc + r * nc + c];
            dataPixels[idx] = IS_MISSING(val) ? 0 : scalarToIndex(val, sliceMin, sliceMax);
        }
    }

    // Indices: (nr-1) x (nc-1) quads, each as 2 triangles
    const indices = new Uint32Array((nr - 1) * (nc - 1) * 6);
    let ii = 0;
    for (let r = 0; r < nr - 1; r++) {
        for (let c = 0; c < nc - 1; c++) {
            const tl = r * nc + c;
            const tr = tl + 1;
            const bl = tl + nc;
            const br = bl + 1;
            indices[ii++] = tl;
            indices[ii++] = bl;
            indices[ii++] = tr;
            indices[ii++] = tr;
            indices[ii++] = bl;
            indices[ii++] = br;
        }
    }

    return {
        positions, texCoords, indices,
        dataPixels, dataWidth: nc, dataHeight: nr,
        level: lev,
    };
}

/**
 * Extract a vertical slice along a given row or column.
 * @param {string} axis - 'row' or 'col'
 * @param {number} position - the row or column index
 */
export function extractVerticalSlice(dataset, varIdx, time, axis, position) {
    const header = dataset.header;
    const grid = dataset.getGrid(time, varIdx);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[varIdx];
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

    const pos = Math.round(position);

    // Dimensions of the slice grid
    const sliceW = axis === 'row' ? nc : nr; // horizontal extent
    const sliceH = nl; // vertical extent (levels)
    const numVerts = sliceW * sliceH;

    const positions = new Float32Array(numVerts * 3);
    const texCoords = new Float32Array(numVerts * 2);
    const dataPixels = new Uint8Array(sliceW * sliceH);

    // Find data range for this slice
    let sliceMin = Infinity, sliceMax = -Infinity;
    for (let l = 0; l < nl; l++) {
        for (let s = 0; s < sliceW; s++) {
            const r = axis === 'row' ? pos : s;
            const c = axis === 'row' ? s : pos;
            const val = grid[l * nr * nc + r * nc + c];
            if (!IS_MISSING(val)) {
                if (val < sliceMin) sliceMin = val;
                if (val > sliceMax) sliceMax = val;
            }
        }
    }

    for (let l = 0; l < nl; l++) {
        const z = vert.levelToZ(l);
        const zNorm = (z - zCenter) / maxRange * 2;

        for (let s = 0; s < sliceW; s++) {
            const r = axis === 'row' ? pos : s;
            const c = axis === 'row' ? s : pos;
            const [x, y] = proj.gridToXY(r, c);

            const idx = l * sliceW + s;
            positions[idx * 3] = (x - xCenter) / maxRange * 2;
            positions[idx * 3 + 1] = (y - yCenter) / maxRange * 2;
            positions[idx * 3 + 2] = zNorm;

            texCoords[idx * 2] = s / (sliceW - 1);
            texCoords[idx * 2 + 1] = l / (sliceH - 1);

            const val = grid[l * nr * nc + r * nc + c];
            dataPixels[idx] = IS_MISSING(val) ? 0 : scalarToIndex(val, sliceMin, sliceMax);
        }
    }

    // Indices
    const indices = new Uint32Array((sliceH - 1) * (sliceW - 1) * 6);
    let ii = 0;
    for (let l = 0; l < sliceH - 1; l++) {
        for (let s = 0; s < sliceW - 1; s++) {
            const tl = l * sliceW + s;
            const tr = tl + 1;
            const bl = tl + sliceW;
            const br = bl + 1;
            indices[ii++] = tl;
            indices[ii++] = bl;
            indices[ii++] = tr;
            indices[ii++] = tr;
            indices[ii++] = bl;
            indices[ii++] = br;
        }
    }

    return {
        positions, texCoords, indices,
        dataPixels, dataWidth: sliceW, dataHeight: sliceH,
        axis, position: pos,
    };
}
