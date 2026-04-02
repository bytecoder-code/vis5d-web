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

    // Tick marks along edges (small perpendicular lines at intervals)
    const ticks = [];
    const tickLen = 0.03;
    const numTicksX = Math.max(2, Math.min(10, Math.round(xRange / maxRange * 10)));
    const numTicksY = Math.max(2, Math.min(10, Math.round(yRange / maxRange * 10)));
    const numTicksZ = Math.max(2, Math.min(10, Math.round(zRange / maxRange * 10)));

    // X-axis ticks along bottom-front edge (c[0] to c[1])
    for (let i = 0; i <= numTicksX; i++) {
        const t = i / numTicksX;
        const x = c[0][0] + t * (c[1][0] - c[0][0]);
        const y = c[0][1], z = c[0][2];
        ticks.push(x, y, z, x, y - tickLen, z);
    }
    // Y-axis ticks along bottom-left edge (c[0] to c[3])
    for (let i = 0; i <= numTicksY; i++) {
        const t = i / numTicksY;
        const y = c[0][1] + t * (c[3][1] - c[0][1]);
        const x = c[0][0], z = c[0][2];
        ticks.push(x, y, z, x - tickLen, y, z);
    }
    // Z-axis ticks along front-left vertical (c[0] to c[4])
    for (let i = 0; i <= numTicksZ; i++) {
        const t = i / numTicksZ;
        const z = c[0][2] + t * (c[4][2] - c[0][2]);
        const x = c[0][0], y = c[0][1];
        ticks.push(x, y, z, x - tickLen, y - tickLen, z);
    }

    // 12 edges as line pairs
    const edges = [
        // Bottom face
        ...c[0], ...c[1], ...c[1], ...c[2], ...c[2], ...c[3], ...c[3], ...c[0],
        // Top face
        ...c[4], ...c[5], ...c[5], ...c[6], ...c[6], ...c[7], ...c[7], ...c[4],
        // Verticals
        ...c[0], ...c[4], ...c[1], ...c[5], ...c[2], ...c[6], ...c[3], ...c[7],
        // Tick marks
        ...ticks,
    ];

    // Axis labels: positions in normalized world coords + text
    // Determine label style based on projection type
    const isGeo = header.projection >= 1 && header.projection <= 5;
    const labels = [
        // X-axis endpoints (columns)
        { pos: [...c[1]], text: isGeo ? 'E' : '+X', align: 'left' },
        { pos: [...c[0]], text: isGeo ? 'W' : '-X', align: 'right' },
        // Y-axis endpoints (rows)
        { pos: [...c[3]], text: isGeo ? 'N' : '+Y', align: 'center' },
        { pos: [...c[0]], text: isGeo ? 'S' : '-Y', align: 'center' },
        // Z-axis endpoints (levels)
        { pos: [...c[4]], text: 'Top', align: 'center' },
        { pos: [...c[0]], text: 'Bot', align: 'center' },
    ];
    // Offset labels slightly outward
    labels[0].pos[0] += 0.05; // E/+X
    labels[1].pos[0] -= 0.05; // W/-X
    labels[2].pos[1] += 0.05; // N/+Y
    labels[3].pos[1] -= 0.05; // S/-Y
    labels[4].pos[2] += 0.05; // Top
    labels[5].pos[2] -= 0.05; // Bot

    return { positions: new Float32Array(edges), labels };
}
