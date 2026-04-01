// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Bounding box wireframe renderer

import { createProjection } from '../data/projection.js';
import { createVerticalTransform } from '../data/vertical.js';

export function createBoundingBox(header) {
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

    function n(x, y, z) {
        return [
            (x - xCenter) / maxRange * 2,
            (y - yCenter) / maxRange * 2,
            (z - zCenter) / maxRange * 2,
        ];
    }

    // 8 corners of bounding box
    const c = [
        n(norm.xMin, norm.yMin, zMin),
        n(norm.xMax, norm.yMin, zMin),
        n(norm.xMax, norm.yMax, zMin),
        n(norm.xMin, norm.yMax, zMin),
        n(norm.xMin, norm.yMin, zMax),
        n(norm.xMax, norm.yMin, zMax),
        n(norm.xMax, norm.yMax, zMax),
        n(norm.xMin, norm.yMax, zMax),
    ];

    // 12 edges as line pairs
    const edges = [
        // Bottom face
        ...c[0], ...c[1], ...c[1], ...c[2], ...c[2], ...c[3], ...c[3], ...c[0],
        // Top face
        ...c[4], ...c[5], ...c[5], ...c[6], ...c[6], ...c[7], ...c[7], ...c[4],
        // Verticals
        ...c[0], ...c[4], ...c[1], ...c[5], ...c[2], ...c[6], ...c[3], ...c[7],
    ];

    return new Float32Array(edges);
}
