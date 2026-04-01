// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Sounding panel — controls for vertical profile sounding diagram

import { createSlider, createCheckbox } from './controls.js';
import { bus } from '../core/event-bus.js';
import { state } from '../core/state.js';

function debounce(fn, ms) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}

export function initSoundingPanel(panelEl) {
    bus.on('dataset-ready', (dataset) => {
        panelEl.innerHTML = '';
        const h = dataset.header;

        const title = document.createElement('h3');
        title.textContent = 'Sounding';
        panelEl.appendChild(title);

        const section = document.createElement('div');
        section.className = 'var-section';

        const { container: cbRow } = createCheckbox('Show', false, (checked) => {
            state._soundingVisible = checked;
            bus.emit('sounding-update');
        });
        state._soundingVisible = false;

        const debouncedUpdate = debounce(() => bus.emit('sounding-update'), 100);

        // Probe position
        const { container: rowSlider } = createSlider(
            'Row', 0, h.nr - 1, Math.floor(h.nr / 2), 1,
            (val) => { state._soundingRow = Math.round(val); debouncedUpdate(); },
        );
        state._soundingRow = Math.floor(h.nr / 2);

        const { container: colSlider } = createSlider(
            'Col', 0, h.nc - 1, Math.floor(h.nc / 2), 1,
            (val) => { state._soundingCol = Math.round(val); debouncedUpdate(); },
        );
        state._soundingCol = Math.floor(h.nc / 2);

        // Variable multi-select (checkboxes)
        const varsTitle = document.createElement('div');
        varsTitle.className = 'control-row';
        varsTitle.innerHTML = '<label style="color:#888">Variables:</label>';

        state._soundingVars = new Set([0]); // default: first variable
        const varCheckboxes = document.createElement('div');
        varCheckboxes.style.cssText = 'max-height:100px;overflow-y:auto;';

        const SOUNDING_COLORS = [
            '#ff5555', '#55ff55', '#5588ff', '#ffff44',
            '#ff66bb', '#44ffcc', '#ff9933', '#aa55ff',
        ];

        for (let i = 0; i < h.numVars; i++) {
            const { container, input } = createCheckbox(
                h.varNames[i],
                i === 0,
                (checked) => {
                    if (checked) state._soundingVars.add(i);
                    else state._soundingVars.delete(i);
                    debouncedUpdate();
                },
            );
            // Color indicator
            const dot = document.createElement('span');
            dot.style.cssText = `display:inline-block;width:8px;height:8px;border-radius:50%;background:${SOUNDING_COLORS[i % SOUNDING_COLORS.length]};margin-right:4px;`;
            container.querySelector('label').prepend(dot);
            varCheckboxes.appendChild(container);
        }

        section.append(cbRow, rowSlider, colSlider, varsTitle, varCheckboxes);
        panelEl.appendChild(section);

        bus.on('timestep-changed', () => {
            if (state._soundingVisible) bus.emit('sounding-update');
        });
    });
}

export const SOUNDING_COLORS = [
    '#ff5555', '#55ff55', '#5588ff', '#ffff44',
    '#ff66bb', '#44ffcc', '#ff9933', '#aa55ff',
];
