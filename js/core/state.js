// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Central application state

import { bus } from './event-bus.js';

export const state = {
    dataset: null,
    currentTime: 0,
    variables: [], // { name, visible, isoLevel, isoVisible, color, minVal, maxVal }
    isosurfaces: new Map(), // key: `${var}_${time}`, value: { positions, normals, indices }
    animating: false,
    animSpeed: 200, // ms per frame
};

export function setDataset(dataset) {
    state.dataset = dataset;
    state.currentTime = 0;
    state.variables = [];
    state.isosurfaces.clear();

    const h = dataset.header;
    for (let i = 0; i < h.numVars; i++) {
        const mid = (h.minVal[i] + h.maxVal[i]) / 2;
        state.variables.push({
            name: h.varNames[i],
            visible: i === 0,
            isoLevel: mid,
            isoVisible: i === 0,
            color: DEFAULT_COLORS[i % DEFAULT_COLORS.length],
            opacity: 1.0,
            minVal: h.minVal[i],
            maxVal: h.maxVal[i],
        });
    }
    bus.emit('dataset-ready', dataset);
}

export function setTimestep(t) {
    state.currentTime = t;
    bus.emit('timestep-changed', t);
}

export function setIsoLevel(varIdx, level) {
    state.variables[varIdx].isoLevel = level;
    bus.emit('iso-level-changed', { varIdx, level });
}

export function setVarVisible(varIdx, visible) {
    state.variables[varIdx].isoVisible = visible;
    bus.emit('render-needed');
}

export function setVarColor(varIdx, color) {
    state.variables[varIdx].color = color;
    bus.emit('render-needed');
}

export function setVarOpacity(varIdx, opacity) {
    state.variables[varIdx].opacity = opacity;
    bus.emit('render-needed');
}

export function storeIsosurface(varIdx, time, mesh) {
    state.isosurfaces.set(`${varIdx}_${time}`, mesh);
    bus.emit('render-needed');
}

const DEFAULT_COLORS = [
    [0.2, 0.6, 1.0],  // blue
    [1.0, 0.3, 0.3],  // red
    [0.3, 1.0, 0.3],  // green
    [1.0, 0.8, 0.2],  // yellow
    [0.8, 0.3, 1.0],  // purple
    [1.0, 0.5, 0.0],  // orange
    [0.0, 1.0, 0.8],  // cyan
    [1.0, 0.4, 0.7],  // pink
];
