// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Slice panel — controls for horizontal and vertical slices

import { createSlider, createCheckbox, createButton } from './controls.js';
import { bus } from '../core/event-bus.js';
import { state } from '../core/state.js';

function debounce(fn, ms) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}

export function initSlicePanel(panelEl) {
    bus.on('dataset-ready', (dataset) => {
        panelEl.innerHTML = '';
        const h = dataset.header;
        const maxNl = Math.max(...h.nl);

        const title = document.createElement('h3');
        title.textContent = 'Slices';
        panelEl.appendChild(title);

        // Variable selector for slices
        const varRow = document.createElement('div');
        varRow.className = 'control-row';
        const varLabel = document.createElement('label');
        varLabel.textContent = 'Var';
        const varSelect = document.createElement('select');
        varSelect.className = 'slice-select';
        for (let i = 0; i < h.numVars; i++) {
            const opt = document.createElement('option');
            opt.value = i;
            opt.textContent = h.varNames[i];
            varSelect.appendChild(opt);
        }
        varRow.append(varLabel, varSelect);
        panelEl.appendChild(varRow);

        // Colormap selector
        const cmRow = document.createElement('div');
        cmRow.className = 'control-row';
        const cmLabel = document.createElement('label');
        cmLabel.textContent = 'Cmap';
        const cmSelect = document.createElement('select');
        cmSelect.className = 'slice-select';
        for (const name of ['rainbow', 'thermal', 'cool-warm', 'grayscale']) {
            const opt = document.createElement('option');
            opt.value = name;
            opt.textContent = name;
            cmSelect.appendChild(opt);
        }
        cmRow.append(cmLabel, cmSelect);
        panelEl.appendChild(cmRow);

        // Horizontal slice
        const hSection = document.createElement('div');
        hSection.className = 'var-section';
        const { container: hCbRow, input: hCb } = createCheckbox('H-Slice', false, (checked) => {
            state._hSliceVisible = checked;
            emitSliceUpdate();
        });
        const debouncedH = debounce(() => emitSliceUpdate(), 100);
        const { container: hSliderRow, input: hSlider } = createSlider(
            'Level', 0, maxNl - 1, Math.floor(maxNl / 2), 1,
            (val) => {
                state._hSliceLevel = Math.round(val);
                debouncedH();
            },
        );
        state._hSliceLevel = Math.floor(maxNl / 2);
        state._hSliceVisible = false;
        hSection.append(hCbRow, hSliderRow);
        panelEl.appendChild(hSection);

        // Vertical slice (along row)
        const vrSection = document.createElement('div');
        vrSection.className = 'var-section';
        const { container: vrCbRow, input: vrCb } = createCheckbox('V-Slice (row)', false, (checked) => {
            state._vSliceRowVisible = checked;
            emitSliceUpdate();
        });
        const debouncedVR = debounce(() => emitSliceUpdate(), 100);
        const { container: vrSliderRow } = createSlider(
            'Row', 0, h.nr - 1, Math.floor(h.nr / 2), 1,
            (val) => {
                state._vSliceRow = Math.round(val);
                debouncedVR();
            },
        );
        state._vSliceRow = Math.floor(h.nr / 2);
        state._vSliceRowVisible = false;
        vrSection.append(vrCbRow, vrSliderRow);
        panelEl.appendChild(vrSection);

        // Vertical slice (along column)
        const vcSection = document.createElement('div');
        vcSection.className = 'var-section';
        const { container: vcCbRow } = createCheckbox('V-Slice (col)', false, (checked) => {
            state._vSliceColVisible = checked;
            emitSliceUpdate();
        });
        const debouncedVC = debounce(() => emitSliceUpdate(), 100);
        const { container: vcSliderRow } = createSlider(
            'Col', 0, h.nc - 1, Math.floor(h.nc / 2), 1,
            (val) => {
                state._vSliceCol = Math.round(val);
                debouncedVC();
            },
        );
        state._vSliceCol = Math.floor(h.nc / 2);
        state._vSliceColVisible = false;
        vcSection.append(vcCbRow, vcSliderRow);
        panelEl.appendChild(vcSection);

        // Color mapping range (inspired by Vis5dPlus MINFUNC/MAXFUNC)
        const mapSection = document.createElement('div');
        mapSection.className = 'var-section';
        const mapTitle = document.createElement('div');
        mapTitle.style.fontSize = '11px';
        mapTitle.style.fontWeight = 'bold';
        mapTitle.textContent = 'Color Range';
        mapSection.appendChild(mapTitle);

        const v0 = state.variables[0];
        const mapRange = v0 ? v0.maxVal - v0.minVal : 1;
        const mapStep = mapRange / 200;

        const { container: mapMinRow, input: mapMinInput } = createSlider(
            'Map Lo', v0 ? v0.minVal : 0, v0 ? v0.maxVal : 1,
            v0 ? v0.minVal : 0, mapStep,
            (val) => { state._sliceMapMin = val; debouncedH(); },
        );
        state._sliceMapMin = v0 ? v0.minVal : 0;

        const { container: mapMaxRow, input: mapMaxInput } = createSlider(
            'Map Hi', v0 ? v0.minVal : 0, v0 ? v0.maxVal : 1,
            v0 ? v0.maxVal : 1, mapStep,
            (val) => { state._sliceMapMax = val; debouncedH(); },
        );
        state._sliceMapMax = v0 ? v0.maxVal : 1;

        mapSection.append(mapMinRow, mapMaxRow);
        panelEl.appendChild(mapSection);

        // Update range sliders when variable changes
        varSelect.addEventListener('change', () => {
            const vi = parseInt(varSelect.value);
            const vv = state.variables[vi];
            if (vv) {
                const r = vv.maxVal - vv.minVal;
                const s = r / 200;
                mapMinInput.min = vv.minVal; mapMinInput.max = vv.maxVal;
                mapMinInput.step = s; mapMinInput.value = vv.minVal;
                state._sliceMapMin = vv.minVal;
                mapMaxInput.min = vv.minVal; mapMaxInput.max = vv.maxVal;
                mapMaxInput.step = s; mapMaxInput.value = vv.maxVal;
                state._sliceMapMax = vv.maxVal;
            }
        });

        // Contour lines toggle
        const { container: contourRow } = createCheckbox('Contour lines', true, (checked) => {
            state._contourVisible = checked;
            emitSliceUpdate();
        });
        state._contourVisible = true;
        panelEl.appendChild(contourRow);

        function emitSliceUpdate() {
            bus.emit('slice-update', {
                varIdx: parseInt(varSelect.value),
                colormap: cmSelect.value,
            });
        }

        varSelect.addEventListener('change', emitSliceUpdate);
        cmSelect.addEventListener('change', emitSliceUpdate);

        // Re-emit on timestep change
        bus.on('timestep-changed', () => {
            if (state._hSliceVisible || state._vSliceRowVisible || state._vSliceColVisible) {
                emitSliceUpdate();
            }
        });
    });
}
