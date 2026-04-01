// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Variable panel — per-variable isosurface controls

import { createSlider, createCheckbox, createColorPicker } from './controls.js';
import { bus } from '../core/event-bus.js';
import { state, setIsoLevel, setVarVisible, setVarColor, setVarOpacity } from '../core/state.js';

function debounce(fn, ms) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}

export function initVariablePanel(panelEl) {
    bus.on('dataset-ready', () => {
        panelEl.innerHTML = '';
        const h = state.dataset.header;

        const title = document.createElement('h3');
        title.textContent = 'Variables';
        panelEl.appendChild(title);

        for (let i = 0; i < h.numVars; i++) {
            const varDiv = document.createElement('div');
            varDiv.className = 'var-section';

            const v = state.variables[i];

            const { container: cbRow } = createCheckbox(
                v.name,
                v.isoVisible,
                (checked) => {
                    setVarVisible(i, checked);
                    if (checked) bus.emit('compute-requested', i);
                },
            );

            const range = v.maxVal - v.minVal;
            const step = range / 200;
            const debouncedCompute = debounce(() => bus.emit('compute-requested', i), 150);
            const { container: sliderRow } = createSlider(
                'Iso',
                v.minVal,
                v.maxVal,
                v.isoLevel,
                step,
                (val) => {
                    setIsoLevel(i, val);
                    debouncedCompute();
                },
            );

            const { container: colorRow } = createColorPicker(
                'Color',
                v.color,
                (rgb) => {
                    setVarColor(i, rgb);
                    rebuildNeeded();
                },
            );

            const { container: opacityRow } = createSlider(
                'Alpha',
                0, 1, v.opacity, 0.01,
                (val) => {
                    setVarOpacity(i, val);
                    rebuildNeeded();
                },
            );

            varDiv.append(cbRow, sliderRow, colorRow, opacityRow);
            panelEl.appendChild(varDiv);
        }
    });
}

const rebuildNeeded = debounce(() => bus.emit('rebuild-meshes'), 50);
