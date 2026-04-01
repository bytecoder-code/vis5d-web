// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Map overlay — generates coordinate grid lines at the bottom of the volume

import { createProjection } from '../data/projection.js';
import { createVerticalTransform } from '../data/vertical.js';

/**
 * Generate coordinate grid lines at the bottom of the bounding box.
 * Works for all projection types — uses world (x, y) coordinates.
 * @param {Object} header - V5D header
 * @param {number} yInterval - interval between horizontal grid lines (in world Y units)
 * @param {number} xInterval - interval between vertical grid lines (in world X units)
 * @returns {Float32Array|null} line segment positions
 */
export function createMapGrid(header, yInterval, xInterval) {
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
    const zNorm = (zMin - zCenter) / maxRange * 2;

    if (yInterval <= 0 || xInterval <= 0) return null;

    function toNorm(x, y) {
        return [
            (x - xCenter) / maxRange * 2,
            (y - yCenter) / maxRange * 2,
        ];
    }

    const lines = [];

    // Use simple straight lines since we're in projected space
    const xMin = norm.xMin, xMax = norm.xMax;
    const yMin = norm.yMin, yMax = norm.yMax;

    // Horizontal lines (constant Y)
    const yStart = Math.ceil(yMin / yInterval) * yInterval;
    for (let y = yStart; y <= yMax; y += yInterval) {
        const [nx1, ny1] = toNorm(xMin, y);
        const [nx2, ny2] = toNorm(xMax, y);
        lines.push(nx1, ny1, zNorm, nx2, ny2, zNorm);
    }

    // Vertical lines (constant X)
    const xStart = Math.ceil(xMin / xInterval) * xInterval;
    for (let x = xStart; x <= xMax; x += xInterval) {
        const [nx1, ny1] = toNorm(x, yMin);
        const [nx2, ny2] = toNorm(x, yMax);
        lines.push(nx1, ny1, zNorm, nx2, ny2, zNorm);
    }

    return lines.length > 0 ? new Float32Array(lines) : null;
}
