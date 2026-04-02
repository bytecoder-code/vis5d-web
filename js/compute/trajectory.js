// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Trajectory computation — traces particles through 3D wind fields
// Supports RK4 integration and adaptive field line tracing (from Vis5dPlus)

import { createProjection } from '../data/projection.js';
import { createVerticalTransform } from '../data/vertical.js';
import { IS_MISSING } from '../core/constants.js';

const MINSTREAMVECTORLENGTH = 1e-20;
const MAXNORM = 1e10;

/**
 * Trace trajectories from seed points through U/V/W wind fields.
 * @param {Dataset} dataset
 * @param {number} uVar - U variable index
 * @param {number} vVar - V variable index
 * @param {number} wVar - W variable index (-1 for 2D)
 * @param {number} time - starting timestep
 * @param {Array} seeds - [{row, col, level}, ...] seed points in grid coords
 * @param {Object} opts - { steps, dt, direction }
 * @returns {Array} trajectories, each is { positions: Float32Array, color: [r,g,b] }
 */
export function computeTrajectories(dataset, uVar, vVar, wVar, time, seeds, opts = {}) {
    const header = dataset.header;
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[uVar];
    const steps = opts.steps || 300;
    const dt = opts.dt || 0.5;
    const direction = opts.direction || 'forward'; // 'forward', 'backward', 'both'
    const mode = opts.mode || 'rk4'; // 'rk4' or 'fieldline'

    const transform = getTransform(header);
    const trajectories = [];
    const colors = TRAJ_COLORS;

    const traceFn = mode === 'fieldline' ? traceFieldLine : tracePath;

    for (let si = 0; si < seeds.length; si++) {
        const seed = seeds[si];
        const color = colors[si % colors.length];
        const points = [];

        if (direction === 'both' || direction === 'backward') {
            const backPts = traceFn(dataset, uVar, vVar, wVar, time, seed, nr, nc, nl, steps, -dt);
            backPts.reverse();
            points.push(...backPts);
        }

        points.push([seed.row, seed.col, seed.level]);

        if (direction === 'both' || direction === 'forward') {
            const fwdPts = traceFn(dataset, uVar, vVar, wVar, time, seed, nr, nc, nl, steps, dt);
            points.push(...fwdPts);
        }

        if (points.length < 2) continue;

        // Convert to world coordinates as line segments
        const positions = new Float32Array((points.length - 1) * 6);
        let pi = 0;
        for (let i = 0; i < points.length - 1; i++) {
            const [x0, y0, z0] = transform(points[i][0], points[i][1], points[i][2]);
            const [x1, y1, z1] = transform(points[i + 1][0], points[i + 1][1], points[i + 1][2]);
            positions[pi++] = x0; positions[pi++] = y0; positions[pi++] = z0;
            positions[pi++] = x1; positions[pi++] = y1; positions[pi++] = z1;
        }

        trajectories.push({ positions, color: [...color, 1.0] });
    }

    return trajectories;
}

function tracePath(dataset, uVar, vVar, wVar, time, seed, nr, nc, nl, steps, dt) {
    const header = dataset.header;
    const uGrid = dataset.getGrid(time, uVar);
    const vGrid = dataset.getGrid(time, vVar);
    const wGrid = wVar >= 0 ? dataset.getGrid(time, wVar) : null;

    function sample(grid, r, c, l) {
        // Trilinear interpolation
        const r0 = Math.floor(r), c0 = Math.floor(c), l0 = Math.floor(l);
        const r1 = Math.min(r0 + 1, nr - 1), c1 = Math.min(c0 + 1, nc - 1), l1 = Math.min(l0 + 1, nl - 1);
        const fr = r - r0, fc = c - c0, fl = l - l0;

        const idx = (rr, cc, ll) => ll * nr * nc + rr * nc + cc;
        const v000 = grid[idx(r0, c0, l0)], v100 = grid[idx(r1, c0, l0)];
        const v010 = grid[idx(r0, c1, l0)], v110 = grid[idx(r1, c1, l0)];
        const v001 = grid[idx(r0, c0, l1)], v101 = grid[idx(r1, c0, l1)];
        const v011 = grid[idx(r0, c1, l1)], v111 = grid[idx(r1, c1, l1)];

        // Check for missing
        if (IS_MISSING(v000) || IS_MISSING(v100) || IS_MISSING(v010) || IS_MISSING(v110) ||
            IS_MISSING(v001) || IS_MISSING(v101) || IS_MISSING(v011) || IS_MISSING(v111)) {
            return null;
        }

        const c00 = v000 * (1 - fr) + v100 * fr;
        const c10 = v010 * (1 - fr) + v110 * fr;
        const c01 = v001 * (1 - fr) + v101 * fr;
        const c11 = v011 * (1 - fr) + v111 * fr;
        const c0_ = c00 * (1 - fc) + c10 * fc;
        const c1_ = c01 * (1 - fc) + c11 * fc;
        return c0_ * (1 - fl) + c1_ * fl;
    }

    function getVelocity(r, c, l) {
        const u = sample(uGrid, r, c, l);
        const v = sample(vGrid, r, c, l);
        const w = wGrid ? sample(wGrid, r, c, l) : 0;
        if (u === null || v === null || w === null) return null;
        return [u, v, w];
    }

    function inBounds(r, c, l) {
        return r >= 0 && r < nr - 1 && c >= 0 && c < nc - 1 && l >= 0 && l < nl - 1;
    }

    const points = [];
    let r = seed.row, c = seed.col, l = seed.level;

    for (let i = 0; i < steps; i++) {
        if (!inBounds(r, c, l)) break;

        // RK4 integration
        const k1 = getVelocity(r, c, l);
        if (!k1) break;

        const r2 = r + k1[1] * dt * 0.5, c2 = c + k1[0] * dt * 0.5, l2 = l + k1[2] * dt * 0.5;
        if (!inBounds(r2, c2, l2)) break;
        const k2 = getVelocity(r2, c2, l2);
        if (!k2) break;

        const r3 = r + k2[1] * dt * 0.5, c3 = c + k2[0] * dt * 0.5, l3 = l + k2[2] * dt * 0.5;
        if (!inBounds(r3, c3, l3)) break;
        const k3 = getVelocity(r3, c3, l3);
        if (!k3) break;

        const r4 = r + k3[1] * dt, c4 = c + k3[0] * dt, l4 = l + k3[2] * dt;
        if (!inBounds(r4, c4, l4)) break;
        const k4 = getVelocity(r4, c4, l4);
        if (!k4) break;

        // Update position: U moves in col direction, V in row direction, W in level direction
        r += (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) * dt / 6;
        c += (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) * dt / 6;
        l += (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]) * dt / 6;

        if (!inBounds(r, c, l)) break;
        points.push([r, c, l]);
    }

    return points;
}

/**
 * Adaptive field line tracer (inspired by Vis5dPlus trace1()).
 * Uses Euler integration with adaptive step normalization to ensure the tracer
 * never moves more than 0.1 grid cells per step, preventing overshooting in
 * high-velocity regions.
 */
function traceFieldLine(dataset, uVar, vVar, wVar, time, seed, nr, nc, nl, maxSteps, dt) {
    const header = dataset.header;
    const uGrid = dataset.getGrid(time, uVar);
    const vGrid = dataset.getGrid(time, vVar);
    const wGrid = wVar >= 0 ? dataset.getGrid(time, wVar) : null;
    const sign = dt > 0 ? 1 : -1;

    function sample(grid, r, c, l) {
        const r0 = Math.floor(r), c0 = Math.floor(c), l0 = Math.floor(l);
        const r1 = Math.min(r0 + 1, nr - 1), c1 = Math.min(c0 + 1, nc - 1), l1 = Math.min(l0 + 1, nl - 1);
        const fr = r - r0, fc = c - c0, fl = l - l0;
        const idx = (rr, cc, ll) => ll * nr * nc + rr * nc + cc;
        const v000 = grid[idx(r0, c0, l0)], v100 = grid[idx(r1, c0, l0)];
        const v010 = grid[idx(r0, c1, l0)], v110 = grid[idx(r1, c1, l0)];
        const v001 = grid[idx(r0, c0, l1)], v101 = grid[idx(r1, c0, l1)];
        const v011 = grid[idx(r0, c1, l1)], v111 = grid[idx(r1, c1, l1)];
        if (IS_MISSING(v000) || IS_MISSING(v100) || IS_MISSING(v010) || IS_MISSING(v110) ||
            IS_MISSING(v001) || IS_MISSING(v101) || IS_MISSING(v011) || IS_MISSING(v111)) return null;
        const c00 = v000 * (1 - fr) + v100 * fr;
        const c10 = v010 * (1 - fr) + v110 * fr;
        const c01 = v001 * (1 - fr) + v101 * fr;
        const c11 = v011 * (1 - fr) + v111 * fr;
        const c0_ = c00 * (1 - fc) + c10 * fc;
        const c1_ = c01 * (1 - fc) + c11 * fc;
        return c0_ * (1 - fl) + c1_ * fl;
    }

    const points = [];
    let r = seed.row, c = seed.col, l = seed.level;

    for (let i = 0; i < maxSteps; i++) {
        if (r < 0 || r >= nr - 1 || c < 0 || c >= nc - 1 || l < 0 || l >= nl - 1) break;

        const u = sample(uGrid, r, c, l);
        const v = sample(vGrid, r, c, l);
        const w = wGrid ? sample(wGrid, r, c, l) : 0;
        if (u === null || v === null || w === null) break;

        // Adaptive step normalization: limit step to 0.1 grid cells
        const maxComponent = Math.max(1e-6, Math.abs(u), Math.abs(v), Math.abs(w));
        if (maxComponent < MINSTREAMVECTORLENGTH) break;

        const norm = 0.1 / maxComponent;
        if (norm > MAXNORM) break;

        // Euler step with normalization (U→col, V→row, W→level)
        c += sign * u * norm;
        r += sign * v * norm;
        l += sign * w * norm;

        if (r < 0 || r >= nr - 1 || c < 0 || c >= nc - 1 || l < 0 || l >= nl - 1) break;
        points.push([r, c, l]);
    }

    return points;
}

function getTransform(header) {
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

    return (r, c, l) => {
        const [x, y] = proj.gridToXY(r, c);
        const z = vert.levelToZ(l);
        return [
            (x - xCenter) / maxRange * 2,
            (y - yCenter) / maxRange * 2,
            (z - zCenter) / maxRange * 2,
        ];
    };
}

/**
 * Generate evenly distributed seed points across the grid.
 */
export function generateSeeds(nr, nc, nl, count, level = -1) {
    const seeds = [];
    if (level >= 0) {
        // 2D seeds at a fixed level
        const sqrtN = Math.ceil(Math.sqrt(count));
        for (let i = 0; i < sqrtN; i++) {
            for (let j = 0; j < sqrtN; j++) {
                seeds.push({
                    row: (i + 0.5) / sqrtN * (nr - 1),
                    col: (j + 0.5) / sqrtN * (nc - 1),
                    level,
                });
            }
        }
    } else {
        // 3D seeds
        const cbrtN = Math.ceil(Math.cbrt(count));
        for (let i = 0; i < cbrtN; i++) {
            for (let j = 0; j < cbrtN; j++) {
                for (let k = 0; k < cbrtN; k++) {
                    seeds.push({
                        row: (i + 0.5) / cbrtN * (nr - 1),
                        col: (j + 0.5) / cbrtN * (nc - 1),
                        level: (k + 0.5) / cbrtN * (nl - 1),
                    });
                }
            }
        }
    }
    return seeds.slice(0, count);
}

const TRAJ_COLORS = [
    [1.0, 0.3, 0.3],
    [0.3, 1.0, 0.3],
    [0.3, 0.5, 1.0],
    [1.0, 1.0, 0.2],
    [1.0, 0.4, 0.8],
    [0.2, 1.0, 0.8],
    [1.0, 0.6, 0.2],
    [0.7, 0.3, 1.0],
];
