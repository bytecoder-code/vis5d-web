// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Isosurface computation dispatcher — sends grids to worker, transforms results

import { WorkerPool } from './worker-pool.js';
import { createProjection } from '../data/projection.js';
import { createVerticalTransform } from '../data/vertical.js';

let pool = null;

export function initIsosurfaceCompute() {
    pool = new WorkerPool('js/compute/isosurface-worker.js');
}

/**
 * Compute an isosurface for a given variable at a given timestep.
 * Returns { positions, normals, indices } in normalized world coordinates.
 */
export async function computeIsosurface(dataset, varIdx, time, isoLevel) {
    const header = dataset.header;
    const grid = dataset.getGrid(time, varIdx);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[varIdx];

    // Make a copy for transfer to worker
    const gridCopy = new Float32Array(grid);

    const result = await pool.dispatch(
        {
            type: 'compute-isosurface',
            grid: gridCopy,
            nr, nc, nl,
            isoLevel,
        },
        [gridCopy.buffer],
    );

    // Transform positions from grid coords (row, col, level) to normalized world coords
    const proj = createProjection(header);
    const vert = createVerticalTransform(header);
    const norm = proj.getNormalizationParams();
    const [zMin, zMax] = vert.getZRange();

    // Normalize to roughly [-1, 1] box
    const xRange = norm.xMax - norm.xMin || 1;
    const yRange = norm.yMax - norm.yMin || 1;
    const zRange = zMax - zMin || 1;
    const maxRange = Math.max(xRange, yRange, zRange);

    const xCenter = (norm.xMin + norm.xMax) / 2;
    const yCenter = (norm.yMin + norm.yMax) / 2;
    const zCenter = (zMin + zMax) / 2;

    const positions = result.positions;
    for (let i = 0; i < positions.length; i += 3) {
        const row = positions[i];
        const col = positions[i + 1];
        const level = positions[i + 2];

        const [x, y] = proj.gridToXY(row, col);
        const z = vert.levelToZ(level);

        positions[i]     = (x - xCenter) / maxRange * 2;
        positions[i + 1] = (y - yCenter) / maxRange * 2;
        positions[i + 2] = (z - zCenter) / maxRange * 2;
    }

    // Normals need to be recomputed in world space if the grid isn't uniform,
    // but for Phase 1 the grid-space normals are a reasonable approximation.

    return {
        positions: result.positions,
        normals: result.normals,
        indices: result.indices,
    };
}
