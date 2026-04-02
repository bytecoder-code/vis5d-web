// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// WebGL2 renderer — sets up context, manages render loop

import { Camera, perspectiveMatrix, mat4Multiply, mat4NormalMatrix } from './camera.js';
import { MeshRenderer } from './mesh-renderer.js';
import { LineRenderer } from './line-renderer.js';
import { SliceRenderer } from './slice-renderer.js';
import { VolumeRenderer } from './volume-renderer.js';
import { TopoRenderer } from './topo-renderer.js';
import * as shaders from './shader-sources.js';

export class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
        if (!gl) throw new Error('WebGL2 not supported');
        this.gl = gl;

        // Compile shaders
        this.surfaceProgram = this._createProgram(shaders.surfaceVertex, shaders.surfaceFragment);
        this.lineProgram = this._createProgram(shaders.lineVertex, shaders.lineFragment);

        // Sub-renderers
        this.meshRenderer = new MeshRenderer(gl, this.surfaceProgram);
        this.lineRenderer = new LineRenderer(gl, this.lineProgram);
        this.sliceRenderer = new SliceRenderer(gl);
        this.volumeRenderer = new VolumeRenderer(gl);
        this.topoRenderer = new TopoRenderer(gl);
        this.camera = new Camera(canvas);

        // Light direction (normalized, world space)
        this.lightDir = new Float32Array([0.577, 0.577, 0.577]); // (1,1,1) normalized
        this.ambient = new Float32Array([0.2, 0.2, 0.2]);
        this.bgColor = [0.08, 0.08, 0.12, 1.0];

        // Setup GL state
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.clearColor(...this.bgColor);

        // 2D overlay canvas for axis labels (inspired by Vis5dPlus axis labeling)
        this.labelCanvas = document.createElement('canvas');
        this.labelCanvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;';
        canvas.parentElement.style.position = 'relative';
        canvas.parentElement.appendChild(this.labelCanvas);
        this.labelCtx = this.labelCanvas.getContext('2d');
        this.axisLabels = null; // set by app when bounding box is created

        this._resizeObserver = new ResizeObserver(() => this._resize());
        this._resizeObserver.observe(canvas);
        this._resize();

        this._needsRender = true;
        this._animFrame = null;
        this._startLoop();
    }

    _resize() {
        const dpr = window.devicePixelRatio || 1;
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        this.labelCanvas.width = rect.width * dpr;
        this.labelCanvas.height = rect.height * dpr;
        this._needsRender = true;
    }

    requestRender() {
        this._needsRender = true;
    }

    _startLoop() {
        const loop = () => {
            this._animFrame = requestAnimationFrame(loop);
            if (this._needsRender || this.camera._changed) {
                this._render();
                this._needsRender = false;
                this.camera._changed = false;
            }
        };
        loop();
    }

    _render() {
        const gl = this.gl;
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        const aspect = this.canvas.width / this.canvas.height;
        const proj = perspectiveMatrix(Math.PI / 4, aspect, 0.01, 100);
        const view = this.camera.getViewMatrix();
        const mvp = mat4Multiply(proj, view);
        const normalMat = mat4NormalMatrix(view);

        // Draw ground plane
        this.topoRenderer.draw(mvp);

        // Draw slices (colored planes)
        this.sliceRenderer.draw(mvp);

        // Draw lines (bounding box + contours)
        this.lineRenderer.draw(mvp);

        // Draw meshes (isosurfaces)
        this.meshRenderer.draw(mvp, normalMat, this.lightDir, this.ambient);

        // Draw volume (transparent slices, uses pre-multiplied alpha)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        this.volumeRenderer.draw(mvp, view);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        // Draw axis labels on 2D overlay
        this._drawLabels(mvp);
    }

    _drawLabels(mvp) {
        const ctx = this.labelCtx;
        const w = this.labelCanvas.width;
        const h = this.labelCanvas.height;
        ctx.clearRect(0, 0, w, h);

        if (!this.axisLabels || this.axisLabels.length === 0) return;

        const dpr = window.devicePixelRatio || 1;
        ctx.font = `${11 * dpr}px monospace`;
        ctx.fillStyle = 'rgba(200, 200, 200, 0.85)';
        ctx.textBaseline = 'middle';

        for (const label of this.axisLabels) {
            const [x, y, z] = label.pos;
            // Project 3D -> clip coords using MVP
            const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
            const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
            const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
            if (cw <= 0) continue; // behind camera

            // NDC -> screen
            const sx = (cx / cw * 0.5 + 0.5) * w;
            const sy = (1 - (cy / cw * 0.5 + 0.5)) * h;

            ctx.textAlign = label.align || 'center';
            ctx.fillText(label.text, sx, sy);
        }
    }

    _createProgram(vertSrc, fragSrc) {
        const gl = this.gl;
        const vs = this._compileShader(gl.VERTEX_SHADER, vertSrc);
        const fs = this._compileShader(gl.FRAGMENT_SHADER, fragSrc);
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            throw new Error('Shader link error: ' + gl.getProgramInfoLog(prog));
        }
        return prog;
    }

    _compileShader(type, source) {
        const gl = this.gl;
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            const info = gl.getShaderInfoLog(shader);
            gl.deleteShader(shader);
            throw new Error('Shader compile error: ' + info);
        }
        return shader;
    }
}
