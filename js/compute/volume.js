// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Volume data preparation — converts grid data to 3D texture format

import { createProjection } from '../data/projection.js';
import { createVerticalTransform } from '../data/vertical.js';
import { IS_MISSING } from '../core/constants.js';
import { generateColormap } from './colormap.js';

/**
 * Prepare volume data for rendering.
 * Returns a Uint8Array (nc * nr * nl) normalized to 0-255 and bounding box.
 */
export function prepareVolumeData(dataset, varIdx, time) {
    const header = dataset.header;
    const grid = dataset.getGrid(time, varIdx);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[varIdx];

    // Find data range
    let dMin = Infinity, dMax = -Infinity;
    for (let i = 0; i < grid.length; i++) {
        if (!IS_MISSING(grid[i])) {
            if (grid[i] < dMin) dMin = grid[i];
            if (grid[i] > dMax) dMax = grid[i];
        }
    }

    const range = dMax - dMin || 1;
    // Normalize to 0-255
    // 3D texture layout for WebGL: texImage3D(width=nc, height=nr, depth=nl)
    // Data must be ordered: for each depth slice (level), row-major within each slice
    const texData = new Uint8Array(nc * nr * nl);
    for (let l = 0; l < nl; l++) {
        for (let r = 0; r < nr; r++) {
            for (let c = 0; c < nc; c++) {
                const srcIdx = l * nr * nc + r * nc + c;
                const dstIdx = l * nr * nc + r * nc + c;
                const val = grid[srcIdx];
                if (IS_MISSING(val)) {
                    texData[dstIdx] = 0;
                } else {
                    texData[dstIdx] = Math.round(((val - dMin) / range) * 255);
                }
            }
        }
    }

    // Compute bounding box in normalized world coords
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

    const boxMin = [
        (norm.xMin - xCenter) / maxRange * 2,
        (norm.yMin - yCenter) / maxRange * 2,
        (zMin - zCenter) / maxRange * 2,
    ];
    const boxMax = [
        (norm.xMax - xCenter) / maxRange * 2,
        (norm.yMax - yCenter) / maxRange * 2,
        (zMax - zCenter) / maxRange * 2,
    ];

    return { texData, nc, nr, nl, boxMin, boxMax, dMin, dMax };
}

/**
 * Generate a colormap with opacity ramp based on threshold values.
 * Values below threshMin are transparent, values above threshMax are at full opacity.
 * @param {string} cmName - colormap name
 * @param {number} opacity - global opacity multiplier (0-1)
 * @param {number} threshMin - lower threshold (in data-value space)
 * @param {number} threshMax - upper threshold
 * @param {number} dMin - data minimum
 * @param {number} dMax - data maximum
 */
export function generateVolumeColormap(cmName, opacity, threshMin, threshMax, dMin, dMax) {
    const base = generateColormap(cmName);
    const range = dMax - dMin || 1;

    // Apply opacity ramp based on thresholds
    for (let i = 0; i < 256; i++) {
        const dataVal = dMin + (i / 255) * range;
        let alpha;
        if (dataVal < threshMin) {
            alpha = 0;
        } else if (dataVal > threshMax) {
            alpha = opacity;
        } else {
            const t = (dataVal - threshMin) / (threshMax - threshMin || 1);
            alpha = t * opacity;
        }
        base[i * 4 + 3] = Math.round(alpha * 255);
    }

    return base;
}
