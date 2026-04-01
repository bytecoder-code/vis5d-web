// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Skew-T / Log-P sounding diagram — renders a 2D overlay showing vertical profiles
// Classic meteorological diagram: temperature on skewed x-axis, pressure on log y-axis

export class SoundingRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = null;
        this.visible = false;
        this.profiles = []; // { values: Float32Array, levels: number, varName, color }
        this.vertArgs = null;
        this.verticalSystem = 0;
        this.probeRow = 0;
        this.probeCol = 0;

        // Diagram dimensions (pixels, will be scaled)
        this.width = 300;
        this.height = 350;
        this.margin = { top: 30, right: 20, bottom: 30, left: 50 };
    }

    /**
     * Set up the 2D canvas overlay for the sounding diagram.
     */
    init(containerEl) {
        this.canvas = document.createElement('canvas');
        this.canvas.id = 'sounding-canvas';
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.canvas.style.cssText = `
            position: absolute; bottom: 10px; right: 10px;
            width: ${this.width}px; height: ${this.height}px;
            background: rgba(10, 10, 30, 0.85);
            border: 1px solid #444;
            border-radius: 6px;
            pointer-events: none;
            display: none;
            z-index: 20;
        `;
        containerEl.appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d');
    }

    setVertical(verticalSystem, vertArgs) {
        this.verticalSystem = verticalSystem;
        this.vertArgs = vertArgs;
    }

    /**
     * Set profile data to display.
     * @param {Array} profiles - [{ values, varName, color, minVal, maxVal }, ...]
     *   values is a Float32Array of length nl (one value per level)
     */
    setProfiles(profiles) {
        this.profiles = profiles;
    }

    show() {
        this.visible = true;
        this.canvas.style.display = 'block';
        this.draw();
    }

    hide() {
        this.visible = false;
        this.canvas.style.display = 'none';
    }

    draw() {
        if (!this.visible || !this.ctx || this.profiles.length === 0) return;

        const ctx = this.ctx;
        const w = this.width, h = this.height;
        const m = this.margin;
        const pw = w - m.left - m.right;
        const ph = h - m.top - m.bottom;

        ctx.clearRect(0, 0, w, h);

        // Background
        ctx.fillStyle = 'rgba(10, 10, 30, 0.9)';
        ctx.fillRect(0, 0, w, h);

        // Title
        ctx.fillStyle = '#90caf9';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Sounding (${this.probeRow.toFixed(0)}, ${this.probeCol.toFixed(0)})`, w / 2, 16);

        // Determine vertical axis range
        const nl = this.profiles[0].values.length;
        const zValues = [];
        for (let l = 0; l < nl; l++) {
            zValues.push(this._levelToZ(l));
        }
        const zMin = Math.min(...zValues);
        const zMax = Math.max(...zValues);
        const zRange = zMax - zMin || 1;

        // Draw grid lines
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 0.5;
        const numGridH = 5;
        for (let i = 0; i <= numGridH; i++) {
            const y = m.top + (i / numGridH) * ph;
            ctx.beginPath();
            ctx.moveTo(m.left, y);
            ctx.lineTo(m.left + pw, y);
            ctx.stroke();

            // Z label
            const zVal = zMax - (i / numGridH) * zRange;
            ctx.fillStyle = '#888';
            ctx.font = '10px monospace';
            ctx.textAlign = 'right';
            ctx.fillText(zVal.toFixed(1), m.left - 4, y + 3);
        }

        const numGridV = 4;
        for (let i = 0; i <= numGridV; i++) {
            const x = m.left + (i / numGridV) * pw;
            ctx.beginPath();
            ctx.moveTo(x, m.top);
            ctx.lineTo(x, m.top + ph);
            ctx.stroke();
        }

        // Z-axis label
        ctx.save();
        ctx.fillStyle = '#888';
        ctx.font = '10px sans-serif';
        ctx.translate(12, m.top + ph / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.fillText('Height', 0, 0);
        ctx.restore();

        // Draw each profile
        for (const prof of this.profiles) {
            const { values, varName, color, minVal, maxVal } = prof;
            const valRange = maxVal - minVal || 1;

            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.beginPath();

            let started = false;
            for (let l = 0; l < nl; l++) {
                const val = values[l];
                if (val >= 1.0e30) { started = false; continue; }

                const t = (val - minVal) / valRange;
                const x = m.left + t * pw;
                const zFrac = (this._levelToZ(l) - zMin) / zRange;
                const y = m.top + (1 - zFrac) * ph;

                if (!started) {
                    ctx.moveTo(x, y);
                    started = true;
                } else {
                    ctx.lineTo(x, y);
                }
            }
            ctx.stroke();

            // Variable name label
            ctx.fillStyle = color;
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'left';
        }

        // Legend
        let legendY = m.top + ph + 18;
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'left';
        const legendItems = this.profiles.map(p => p.varName);
        const legendColors = this.profiles.map(p => p.color);
        let legendX = m.left;
        for (let i = 0; i < legendItems.length; i++) {
            ctx.fillStyle = legendColors[i];
            ctx.fillRect(legendX, legendY - 7, 10, 10);
            ctx.fillText(legendItems[i], legendX + 13, legendY);
            legendX += ctx.measureText(legendItems[i]).width + 22;
            if (legendX > w - m.right - 30) {
                legendX = m.left;
                legendY += 14;
            }
        }
    }

    _levelToZ(level) {
        if (!this.vertArgs) return level;
        const vs = this.verticalSystem;
        if (vs === 0 || vs === 1) {
            return this.vertArgs[0] + level * this.vertArgs[1];
        }
        if (vs === 2 || vs === 3) {
            return this.vertArgs[level] || level;
        }
        return level;
    }
}
