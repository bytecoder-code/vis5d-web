// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Wind panel — controls for wind vectors, barbs, and streamlines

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

export function initWindPanel(panelEl) {
    bus.on('dataset-ready', (dataset) => {
        panelEl.innerHTML = '';
        const h = dataset.header;

        const title = document.createElement('h3');
        title.textContent = 'Wind';
        panelEl.appendChild(title);

        // U variable selector
        const uRow = createVarSelect('U var', h, 'U');
        panelEl.appendChild(uRow.container);

        // V variable selector
        const vRow = createVarSelect('V var', h, 'V');
        panelEl.appendChild(vRow.container);

        const maxNl = Math.max(...h.nl);
        const section = document.createElement('div');
        section.className = 'var-section';

        // Display mode
        const modeRow = document.createElement('div');
        modeRow.className = 'control-row';
        const modeLabel = document.createElement('label');
        modeLabel.textContent = 'Mode';
        const modeSelect = document.createElement('select');
        modeSelect.className = 'slice-select';
        for (const m of ['vectors', 'barbs', 'streamlines']) {
            const opt = document.createElement('option');
            opt.value = m;
            opt.textContent = m;
            modeSelect.appendChild(opt);
        }
        modeRow.append(modeLabel, modeSelect);

        // Enable toggle
        const { container: cbRow } = createCheckbox('Enabled', false, (checked) => {
            state._windVisible = checked;
            emitUpdate();
        });
        state._windVisible = false;

        const debouncedUpdate = debounce(() => emitUpdate(), 100);

        // Level slider
        const { container: levelRow } = createSlider(
            'Level', 0, maxNl - 1, Math.floor(maxNl / 2), 1,
            (val) => { state._windLevel = Math.round(val); debouncedUpdate(); },
        );
        state._windLevel = Math.floor(maxNl / 2);

        // Density (widened range per Vis5dPlus)
        const { container: densityRow } = createSlider(
            'Density', 0.01, 5.0, 0.4, 0.01,
            (val) => { state._windDensity = val; debouncedUpdate(); },
        );
        state._windDensity = 0.4;

        // Scale
        const { container: scaleRow } = createSlider(
            'Scale', 0.01, 0.5, 0.08, 0.005,
            (val) => { state._windScale = val; debouncedUpdate(); },
        );
        state._windScale = 0.08;

        // Max steps (for streamlines)
        const { container: stepsRow } = createSlider(
            'Max Steps', 50, 2000, 500, 50,
            (val) => { state._windMaxSteps = Math.round(val); debouncedUpdate(); },
        );
        state._windMaxSteps = 500;

        section.append(modeRow, cbRow, levelRow, densityRow, scaleRow, stepsRow);
        panelEl.appendChild(section);

        modeSelect.addEventListener('change', emitUpdate);
        uRow.select.addEventListener('change', emitUpdate);
        vRow.select.addEventListener('change', emitUpdate);

        function emitUpdate() {
            bus.emit('wind-update', {
                uVar: parseInt(uRow.select.value),
                vVar: parseInt(vRow.select.value),
                mode: modeSelect.value,
            });
        }

        bus.on('timestep-changed', () => {
            if (state._windVisible) emitUpdate();
        });
    });
}

function createVarSelect(label, header, defaultHint) {
    const container = document.createElement('div');
    container.className = 'control-row';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    const select = document.createElement('select');
    select.className = 'slice-select';

    let defaultIdx = 0;
    for (let i = 0; i < header.numVars; i++) {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = header.varNames[i];
        select.appendChild(opt);
        if (header.varNames[i].toUpperCase() === defaultHint) defaultIdx = i;
    }
    select.value = defaultIdx;
    container.append(lbl, select);
    return { container, select };
}
