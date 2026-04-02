// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// App bootstrap — wires all modules together

import { bus } from './core/event-bus.js';
import { state, setDataset, storeIsosurface } from './core/state.js';
import { parseV5DHeader } from './io/v5d-parser.js';
import { initFileLoader } from './io/file-loader.js';
import { Dataset } from './data/dataset.js';
import { initIsosurfaceCompute, computeIsosurface } from './compute/isosurface.js';
import { initContourCompute, computeHSliceContours, computeVSliceContours } from './compute/contour.js';
import { extractHorizontalSlice, extractVerticalSlice } from './compute/slice.js';
import { generateColormap, generateMappedColormap } from './compute/colormap.js';
import { prepareVolumeData, generateVolumeColormap } from './compute/volume.js';
import { computeWindVectors, computeWindBarbs, computeStreamlines } from './compute/wind.js';
import { computeTrajectories, generateSeeds } from './compute/trajectory.js';
import { Renderer } from './render/renderer.js';
import { createMapGrid } from './render/map-overlay.js';
import { createBoundingBox } from './render/box-renderer.js';
import { initVariablePanel } from './ui/variable-panel.js';
import { initInfoPanel } from './ui/info-panel.js';
import { initTimePanel } from './ui/time-panel.js';
import { initSlicePanel } from './ui/slice-panel.js';
import { initVolumePanel } from './ui/volume-panel.js';
import { initWindPanel } from './ui/wind-panel.js';
import { initTrajectoryPanel } from './ui/trajectory-panel.js';
import { initMapPanel } from './ui/map-panel.js';
import { initSoundingPanel, SOUNDING_COLORS } from './ui/sounding-panel.js';
import { initDatasetPanel } from './ui/dataset-panel.js';
import { SoundingRenderer } from './render/sounding.js';
import { createProjection } from './data/projection.js';
import { createVerticalTransform } from './data/vertical.js';

let renderer;
let soundingRenderer;
let computeInFlight = new Set();
// Track line objects so we can selectively clear them
let boundingBoxObj = null;
let contourLineObjs = [];
let windLineObjs = [];
let trajLineObjs = [];
let mapLineObjs = [];

function init() {
    const canvas = document.getElementById('viewport');
    const fileInput = document.getElementById('file-input');
    const dropZone = document.getElementById('drop-zone');
    const varPanel = document.getElementById('var-panel');
    const infoPanel = document.getElementById('info-panel');
    const statusEl = document.getElementById('status');

    fetch('package.json').then(r => r.json()).then(pkg => {
        document.getElementById('version-label').textContent = `v${pkg.version}`;
    });

    renderer = new Renderer(canvas);
    soundingRenderer = new SoundingRenderer();
    soundingRenderer.init(document.getElementById('viewport-container'));
    initIsosurfaceCompute();
    initContourCompute();
    initFileLoader(dropZone, fileInput);
    initVariablePanel(varPanel);
    initTimePanel(document.getElementById('time-panel'));
    initSlicePanel(document.getElementById('slice-panel'));
    initVolumePanel(document.getElementById('volume-panel'));
    initWindPanel(document.getElementById('wind-panel'));
    initTrajectoryPanel(document.getElementById('trajectory-panel'));
    initMapPanel(document.getElementById('map-panel'));
    initSoundingPanel(document.getElementById('sounding-panel'));
    initDatasetPanel(document.getElementById('dataset-panel'));
    initInfoPanel(infoPanel);

    // File loaded → parse header → create dataset
    bus.on('file-loaded', ({ buffer, name }) => {
        statusEl.textContent = `Parsing ${name}...`;
        try {
            const header = parseV5DHeader(buffer);
            console.log('V5D Header:', header);
            const dataset = new Dataset(header, buffer);
            state._lastFileName = name;
            setDataset(dataset);
            statusEl.textContent = `Loaded: ${name}`;
            dropZone.classList.add('hidden');
        } catch (err) {
            statusEl.textContent = `Error: ${err.message}`;
            console.error(err);
        }
    });

    // Dataset ready → setup bounding box and compute initial isosurface
    bus.on('dataset-ready', (dataset) => {
        renderer.lineRenderer.clear();
        renderer.meshRenderer.clear();
        renderer.sliceRenderer.clear();
        renderer.volumeRenderer.clear();
        boundingBoxObj = null;
        contourLineObjs = [];
        windLineObjs = [];
        trajLineObjs = [];
        mapLineObjs = [];

        // Bounding box with axis labels and tick marks
        const box = createBoundingBox(dataset.header);
        boundingBoxObj = renderer.lineRenderer.upload(box.positions, [0.4, 0.4, 0.4, 1.0]);
        renderer.axisLabels = box.labels;

        // Ground plane
        const proj = createProjection(dataset.header);
        const vert = createVerticalTransform(dataset.header);
        const norm = proj.getNormalizationParams();
        const [zMin, zMax] = vert.getZRange();
        const xRange = norm.xMax - norm.xMin || 1;
        const yRange = norm.yMax - norm.yMin || 1;
        const zRange = zMax - zMin || 1;
        const maxRange = Math.max(xRange, yRange, zRange);
        const xCenter = (norm.xMin + norm.xMax) / 2;
        const yCenter = (norm.yMin + norm.yMax) / 2;
        const zCenter = (zMin + zMax) / 2;
        const boxMin = [(norm.xMin-xCenter)/maxRange*2, (norm.yMin-yCenter)/maxRange*2, (zMin-zCenter)/maxRange*2];
        const boxMax = [(norm.xMax-xCenter)/maxRange*2, (norm.yMax-yCenter)/maxRange*2, (zMax-zCenter)/maxRange*2];
        renderer.topoRenderer.createGroundPlane(boxMin, boxMax);
        renderer.topoRenderer.visible = true;

        // Sounding setup
        soundingRenderer.setVertical(dataset.header.verticalSystem, dataset.header.vertArgs);

        // Multi-dataset tracking
        if (!state.datasets) state.datasets = [];
        state.datasets.push({ name: state._lastFileName || 'dataset', dataset, visible: true });
        state.activeDatasetIdx = state.datasets.length - 1;
        bus.emit('dataset-added');

        renderer.requestRender();

        // Compute isosurface for first visible variable
        for (let i = 0; i < state.variables.length; i++) {
            if (state.variables[i].isoVisible) {
                triggerCompute(i);
            }
        }
    });

    // Compute requested (from UI)
    bus.on('compute-requested', (varIdx) => {
        triggerCompute(varIdx);
    });

    // Slice update requested
    bus.on('slice-update', (params) => {
        rebuildSlices(params);
    });

    // Volume update requested
    bus.on('volume-update', (params) => {
        rebuildVolume(params);
    });

    // Wind update requested
    bus.on('wind-update', (params) => {
        rebuildWind(params);
    });

    // Trajectory update requested
    bus.on('trajectory-update', (params) => {
        rebuildTrajectories(params);
    });

    // Map overlay update
    bus.on('map-update', () => {
        rebuildMapOverlay();
    });

    // Sounding update
    bus.on('sounding-update', () => {
        rebuildSounding();
    });

    // Render needed
    bus.on('render-needed', () => {
        renderer.requestRender();
    });

    bus.on('loading-start', (name) => {
        statusEl.textContent = `Loading ${name}...`;
    });

    bus.on('loading-error', (msg) => {
        statusEl.textContent = `Error: ${msg}`;
    });

    // Color/opacity changed — rebuild GPU meshes without recomputing
    bus.on('rebuild-meshes', () => {
        rebuildMeshes();
    });
}

async function triggerCompute(varIdx) {
    const v = state.variables[varIdx];
    if (!v || !state.dataset) return;

    const key = `${varIdx}_${state.currentTime}`;
    if (computeInFlight.has(key)) return;
    computeInFlight.add(key);

    const statusEl = document.getElementById('status');
    statusEl.textContent = `Computing isosurface for ${v.name}...`;

    try {
        const mesh = await computeIsosurface(
            state.dataset, varIdx, state.currentTime, v.isoLevel,
        );

        if (mesh.positions.length === 0) {
            statusEl.textContent = `No surface at iso=${v.isoLevel.toFixed(2)} for ${v.name}`;
        } else {
            statusEl.textContent = `${v.name}: ${mesh.indices.length / 3} triangles`;
        }

        storeIsosurface(varIdx, state.currentTime, mesh);
        rebuildMeshes();
    } catch (err) {
        statusEl.textContent = `Error: ${err.message}`;
        console.error(err);
    }

    computeInFlight.delete(key);
}

function rebuildMeshes() {
    renderer.meshRenderer.clear();

    for (let i = 0; i < state.variables.length; i++) {
        const v = state.variables[i];
        if (!v.isoVisible) continue;

        const key = `${i}_${state.currentTime}`;
        const mesh = state.isosurfaces.get(key);
        if (!mesh || mesh.positions.length === 0) continue;

        renderer.meshRenderer.upload(
            mesh.positions, mesh.normals, mesh.indices,
            v.color, v.opacity,
        );
    }

    renderer.requestRender();
}

async function rebuildSlices({ varIdx, colormap }) {
    if (!state.dataset) return;

    // Clear existing slices and contour lines (preserve bounding box + wind)
    renderer.sliceRenderer.clear();
    removeLineObjects(contourLineObjs);
    contourLineObjs = [];

    const vv = state.variables[varIdx];
    const hasCustomRange = state._sliceMapMin != null && state._sliceMapMax != null &&
        vv && (state._sliceMapMin !== vv.minVal || state._sliceMapMax !== vv.maxVal);
    const cmData = hasCustomRange
        ? generateMappedColormap(colormap, vv.minVal, vv.maxVal, state._sliceMapMin, state._sliceMapMax)
        : generateColormap(colormap);
    const contourColor = [1.0, 1.0, 1.0, 0.8];

    // Horizontal slice
    if (state._hSliceVisible) {
        const slice = extractHorizontalSlice(
            state.dataset, varIdx, state.currentTime, state._hSliceLevel,
        );
        renderer.sliceRenderer.upload(
            slice.positions, slice.texCoords, slice.indices,
            slice.dataPixels, slice.dataWidth, slice.dataHeight,
            cmData, 0.85,
        );

        if (state._contourVisible) {
            try {
                const contours = await computeHSliceContours(
                    state.dataset, varIdx, state.currentTime, state._hSliceLevel,
                );
                for (const c of contours) {
                    if (c.positions.length > 0) {
                        contourLineObjs.push(renderer.lineRenderer.upload(c.positions, contourColor));
                    }
                }
            } catch (e) {
                console.warn('Contour computation failed:', e);
            }
        }
    }

    // Vertical slice along row
    if (state._vSliceRowVisible) {
        const slice = extractVerticalSlice(
            state.dataset, varIdx, state.currentTime, 'row', state._vSliceRow,
        );
        renderer.sliceRenderer.upload(
            slice.positions, slice.texCoords, slice.indices,
            slice.dataPixels, slice.dataWidth, slice.dataHeight,
            cmData, 0.85,
        );

        if (state._contourVisible) {
            try {
                const contours = await computeVSliceContours(
                    state.dataset, varIdx, state.currentTime, 'row', state._vSliceRow,
                );
                for (const c of contours) {
                    if (c.positions.length > 0) {
                        contourLineObjs.push(renderer.lineRenderer.upload(c.positions, contourColor));
                    }
                }
            } catch (e) {
                console.warn('Contour computation failed:', e);
            }
        }
    }

    // Vertical slice along column
    if (state._vSliceColVisible) {
        const slice = extractVerticalSlice(
            state.dataset, varIdx, state.currentTime, 'col', state._vSliceCol,
        );
        renderer.sliceRenderer.upload(
            slice.positions, slice.texCoords, slice.indices,
            slice.dataPixels, slice.dataWidth, slice.dataHeight,
            cmData, 0.85,
        );

        if (state._contourVisible) {
            try {
                const contours = await computeVSliceContours(
                    state.dataset, varIdx, state.currentTime, 'col', state._vSliceCol,
                );
                for (const c of contours) {
                    if (c.positions.length > 0) {
                        contourLineObjs.push(renderer.lineRenderer.upload(c.positions, contourColor));
                    }
                }
            } catch (e) {
                console.warn('Contour computation failed:', e);
            }
        }
    }

    renderer.requestRender();
}

function removeLineObjects(objs) {
    const gl = renderer.gl;
    for (const obj of objs) {
        const idx = renderer.lineRenderer.objects.indexOf(obj);
        if (idx >= 0) renderer.lineRenderer.objects.splice(idx, 1);
        gl.deleteVertexArray(obj.vao);
        gl.deleteBuffer(obj.buf);
    }
}

function rebuildWind({ uVar, vVar, mode }) {
    if (!state.dataset) return;

    removeLineObjects(windLineObjs);
    windLineObjs = [];

    if (!state._windVisible) {
        renderer.requestRender();
        return;
    }

    const windColor = [0.0, 1.0, 0.6, 1.0]; // green-cyan
    let positions;

    if (mode === 'vectors') {
        positions = computeWindVectors(
            state.dataset, uVar, vVar, state.currentTime,
            state._windLevel, state._windDensity, state._windScale,
        );
    } else if (mode === 'barbs') {
        positions = computeWindBarbs(
            state.dataset, uVar, vVar, state.currentTime,
            state._windLevel, state._windDensity, state._windScale,
        );
    } else if (mode === 'streamlines') {
        const numSeeds = Math.round(state._windDensity * 100);
        positions = computeStreamlines(
            state.dataset, uVar, vVar, state.currentTime,
            state._windLevel, numSeeds, state._windScale,
            state._windMaxSteps || 500,
        );
    }

    if (positions && positions.length > 0) {
        windLineObjs.push(renderer.lineRenderer.upload(positions, windColor));
    }

    renderer.requestRender();
}

function rebuildSounding() {
    if (!state.dataset) return;

    if (!state._soundingVisible) {
        soundingRenderer.hide();
        return;
    }

    const h = state.dataset.header;
    const row = state._soundingRow;
    const col = state._soundingCol;
    const profiles = [];

    for (const varIdx of state._soundingVars) {
        const grid = state.dataset.getGrid(state.currentTime, varIdx);
        const nl = h.nl[varIdx];
        const nr = h.nr;
        const nc = h.nc;
        const values = new Float32Array(nl);

        for (let l = 0; l < nl; l++) {
            values[l] = grid[l * nr * nc + row * nc + col];
        }

        profiles.push({
            values,
            varName: h.varNames[varIdx],
            color: SOUNDING_COLORS[varIdx % SOUNDING_COLORS.length],
            minVal: h.minVal[varIdx],
            maxVal: h.maxVal[varIdx],
        });
    }

    soundingRenderer.probeRow = row;
    soundingRenderer.probeCol = col;
    soundingRenderer.setProfiles(profiles);
    soundingRenderer.show();
}

function rebuildMapOverlay() {
    if (!state.dataset) return;

    removeLineObjects(mapLineObjs);
    mapLineObjs = [];

    if (!state._mapGridVisible) {
        renderer.requestRender();
        return;
    }

    const gridLines = createMapGrid(
        state.dataset.header,
        state._mapLatInterval,
        state._mapLonInterval,
    );

    if (gridLines) {
        mapLineObjs.push(renderer.lineRenderer.upload(gridLines, [0.5, 0.7, 0.5, 0.9]));
    }

    renderer.requestRender();
}

function rebuildTrajectories({ uVar, vVar, wVar }) {
    if (!state.dataset) return;

    removeLineObjects(trajLineObjs);
    trajLineObjs = [];

    if (!state._trajVisible) {
        renderer.requestRender();
        return;
    }

    const h = state.dataset.header;
    const seedLevel = state._trajSeeds3D ? -1 : state._trajSeedLevel;
    const seeds = generateSeeds(h.nr, h.nc, Math.max(...h.nl), state._trajSeeds, seedLevel);

    const trajectories = computeTrajectories(
        state.dataset, uVar, vVar, wVar, state.currentTime, seeds,
        { steps: state._trajSteps, dt: state._trajDt, direction: state._trajDirection, mode: state._trajMode || 'rk4' },
    );

    for (const traj of trajectories) {
        if (traj.positions.length > 0) {
            trajLineObjs.push(renderer.lineRenderer.upload(traj.positions, traj.color, 3));
        }
    }

    renderer.requestRender();
}

function rebuildVolume({ action, varIdx, colormap }) {
    if (!state.dataset) return;

    const vr = renderer.volumeRenderer;

    if (action === 'remove') {
        vr.removeVolume(varIdx);
        renderer.requestRender();
        return;
    }

    // action === 'add': upload volume data and colormap
    const vs = state._volumes && state._volumes.get(varIdx);
    if (!vs || !vs.enabled) {
        vr.removeVolume(varIdx);
        renderer.requestRender();
        return;
    }

    const vol = prepareVolumeData(state.dataset, varIdx, state.currentTime);
    vr.addVolume(varIdx, vol.texData, vol.nc, vol.nr, vol.nl, vol.boxMin, vol.boxMax);

    const cmData = generateVolumeColormap(
        colormap,
        vs.opacity,
        vs.threshMin,
        vs.threshMax,
        vol.dMin, vol.dMax,
    );
    vr.setColormap(varIdx, cmData);
    vr.numSlices = state._volumeSlices || 128;

    renderer.requestRender();
}

document.addEventListener('DOMContentLoaded', init);
