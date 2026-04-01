// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Map panel — controls for map grid overlay

import { createSlider, createCheckbox } from './controls.js';
import { bus } from '../core/event-bus.js';
import { state } from '../core/state.js';
import { createProjection } from '../data/projection.js';

function debounce(fn, ms) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}

export function initMapPanel(panelEl) {
    bus.on('dataset-ready', (dataset) => {
        panelEl.innerHTML = '';
        const h = dataset.header;

        const title = document.createElement('h3');
        title.textContent = 'Map Grid';
        panelEl.appendChild(title);

        const section = document.createElement('div');
        section.className = 'var-section';

        // Compute data extent to set sensible defaults
        const proj = createProjection(h);
        const bounds = proj.getNormalizationParams();
        const xExtent = Math.abs(bounds.xMax - bounds.xMin) || 1;
        const yExtent = Math.abs(bounds.yMax - bounds.yMin) || 1;
        const defaultInterval = Math.max(xExtent, yExtent) / 5;
        const maxInterval = Math.max(xExtent, yExtent);
        const minInterval = maxInterval / 200;
        const step = minInterval;

        const { container: cbRow } = createCheckbox('Show grid', false, (checked) => {
            state._mapGridVisible = checked;
            bus.emit('map-update');
        });
        state._mapGridVisible = false;

        const debouncedUpdate = debounce(() => bus.emit('map-update'), 100);

        const { container: latRow } = createSlider(
            'Y int', minInterval, maxInterval, defaultInterval, step,
            (val) => { state._mapLatInterval = val; debouncedUpdate(); },
        );
        state._mapLatInterval = defaultInterval;

        const { container: lonRow } = createSlider(
            'X int', minInterval, maxInterval, defaultInterval, step,
            (val) => { state._mapLonInterval = val; debouncedUpdate(); },
        );
        state._mapLonInterval = defaultInterval;

        section.append(cbRow, latRow, lonRow);
        panelEl.appendChild(section);
    });
}
