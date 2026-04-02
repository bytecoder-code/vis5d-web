// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Trajectory panel — controls for 3D particle trajectories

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

export function initTrajectoryPanel(panelEl) {
    bus.on('dataset-ready', (dataset) => {
        panelEl.innerHTML = '';
        const h = dataset.header;

        const title = document.createElement('h3');
        title.textContent = 'Trajectories';
        panelEl.appendChild(title);

        // U/V/W variable selectors
        const uRow = createVarSelect('U var', h, 'U');
        const vRow = createVarSelect('V var', h, 'V');
        const wRow = createVarSelect('W var', h, 'W', true);
        panelEl.append(uRow.container, vRow.container, wRow.container);

        const section = document.createElement('div');
        section.className = 'var-section';

        const { container: cbRow } = createCheckbox('Enabled', false, (checked) => {
            state._trajVisible = checked;
            emitUpdate();
        });
        state._trajVisible = false;

        const debouncedUpdate = debounce(() => emitUpdate(), 200);

        // Integration mode
        const modeRow = document.createElement('div');
        modeRow.className = 'control-row';
        const modeLabel = document.createElement('label');
        modeLabel.textContent = 'Mode';
        const modeSelect = document.createElement('select');
        modeSelect.className = 'slice-select';
        for (const [val, label] of [['rk4', 'RK4 Trajectory'], ['fieldline', 'Field Line (adaptive)']]) {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = label;
            modeSelect.appendChild(opt);
        }
        modeRow.append(modeLabel, modeSelect);
        state._trajMode = 'rk4';

        // Direction
        const dirRow = document.createElement('div');
        dirRow.className = 'control-row';
        const dirLabel = document.createElement('label');
        dirLabel.textContent = 'Dir';
        const dirSelect = document.createElement('select');
        dirSelect.className = 'slice-select';
        for (const d of ['forward', 'backward', 'both']) {
            const opt = document.createElement('option');
            opt.value = d;
            opt.textContent = d;
            dirSelect.appendChild(opt);
        }
        dirRow.append(dirLabel, dirSelect);

        // Seed count
        const { container: seedRow } = createSlider(
            'Seeds', 1, 64, 9, 1,
            (val) => { state._trajSeeds = Math.round(val); debouncedUpdate(); },
        );
        state._trajSeeds = 9;

        // Seed level (-1 = 3D seeds)
        const maxNl = Math.max(...h.nl);
        const { container: levelRow } = createSlider(
            'Seed Lev', 0, maxNl - 1, Math.floor(maxNl / 2), 1,
            (val) => { state._trajSeedLevel = Math.round(val); debouncedUpdate(); },
        );
        state._trajSeedLevel = Math.floor(maxNl / 2);

        // 3D seeds toggle
        const { container: seed3dRow } = createCheckbox('3D seeds', false, (checked) => {
            state._trajSeeds3D = checked;
            debouncedUpdate();
        });
        state._trajSeeds3D = false;

        // Steps
        const { container: stepsRow } = createSlider(
            'Steps', 50, 1000, 300, 10,
            (val) => { state._trajSteps = Math.round(val); debouncedUpdate(); },
        );
        state._trajSteps = 300;

        // Step size
        const { container: dtRow } = createSlider(
            'Step size', 0.05, 2.0, 0.5, 0.05,
            (val) => { state._trajDt = val; debouncedUpdate(); },
        );
        state._trajDt = 0.5;

        section.append(cbRow, modeRow, dirRow, seedRow, levelRow, seed3dRow, stepsRow, dtRow);
        panelEl.appendChild(section);

        modeSelect.addEventListener('change', () => { state._trajMode = modeSelect.value; emitUpdate(); });
        dirSelect.addEventListener('change', () => { state._trajDirection = dirSelect.value; emitUpdate(); });
        uRow.select.addEventListener('change', emitUpdate);
        vRow.select.addEventListener('change', emitUpdate);
        wRow.select.addEventListener('change', emitUpdate);
        state._trajDirection = 'forward';

        function emitUpdate() {
            bus.emit('trajectory-update', {
                uVar: parseInt(uRow.select.value),
                vVar: parseInt(vRow.select.value),
                wVar: wRow.select.value === '-1' ? -1 : parseInt(wRow.select.value),
            });
        }

        bus.on('timestep-changed', () => {
            if (state._trajVisible) emitUpdate();
        });
    });
}

function createVarSelect(label, header, defaultHint, includeNone = false) {
    const container = document.createElement('div');
    container.className = 'control-row';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    const select = document.createElement('select');
    select.className = 'slice-select';

    if (includeNone) {
        const opt = document.createElement('option');
        opt.value = -1;
        opt.textContent = '(none)';
        select.appendChild(opt);
    }

    let defaultIdx = includeNone ? -1 : 0;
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
