// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Simple WebWorker pool with task queue

export class WorkerPool {
    constructor(workerUrl, poolSize = 2) {
        this.workers = [];
        this.queue = [];
        this.pending = new Map();
        this.nextId = 0;

        const n = Math.min(poolSize, navigator.hardwareConcurrency || 2);
        for (let i = 0; i < n; i++) {
            const w = new Worker(workerUrl);
            w.busy = false;
            w.onmessage = (e) => this._onMessage(w, e);
            this.workers.push(w);
        }
    }

    dispatch(message, transfers = []) {
        return new Promise((resolve, reject) => {
            const id = this.nextId++;
            message.id = id;
            this.pending.set(id, { resolve, reject });

            const worker = this.workers.find(w => !w.busy);
            if (worker) {
                worker.busy = true;
                worker.postMessage(message, transfers);
            } else {
                this.queue.push({ message, transfers });
            }
        });
    }

    _onMessage(worker, e) {
        const { id } = e.data;
        const task = this.pending.get(id);
        if (task) {
            this.pending.delete(id);
            task.resolve(e.data);
        }

        // Process next queued task
        if (this.queue.length > 0) {
            const next = this.queue.shift();
            worker.postMessage(next.message, next.transfers);
        } else {
            worker.busy = false;
        }
    }

    terminate() {
        for (const w of this.workers) w.terminate();
        this.workers = [];
    }
}
