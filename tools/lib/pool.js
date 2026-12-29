/*
  The jobs of src/core/jobs.js on several processor cores. The page gives the same jobs to its background workers.

    const pool = new Pool(4);
    const result = await pool.run('match', job, progress => ...);
    pool.end();
*/
const { Worker, isMainThread, parentPort } = require('worker_threads');
const { load } = require('../../scripts/parts');

if (!isMainThread) {
  const { workerMain, ChessEngine } = load();
  workerMain({ post: message => parentPort.postMessage(message), on: f => parentPort.on('message', f) }, ChessEngine);
}

class Pool {
  constructor(size) {
    this.size = size;
    this.queue = [];
    this.running = new Map();
    this.count = 0;
    this.workers = Array.from({ length: size }, () => this.start());
  }

  start() {
    const worker = new Worker(__filename);
    worker.free = true;
    worker.on('message', ({ id, ev, r, err }) => {
      const job = this.running.get(id);
      if (ev) {
        if (job.progress) job.progress(ev);
        return;
      }
      this.running.delete(id);
      worker.free = true;
      this.next();
      if (err) job.reject(new Error(err));
      else job.resolve(r);
    });
    worker.on('error', error => {
      console.error(error);
      process.exit(1);
    });
    return worker;
  }

  /* Hands waiting jobs to the workers that have nothing to do. */
  next() {
    for (const worker of this.workers) {
      if (!worker.free || !this.queue.length) continue;
      worker.free = false;
      worker.postMessage(this.queue.shift());
    }
  }

  run(type, job, progress) {
    return new Promise((resolve, reject) => {
      const id = ++this.count;
      this.running.set(id, { resolve, reject, progress });
      this.queue.push({ id, type, job });
      this.next();
    });
  }

  end() {
    for (const worker of this.workers) worker.terminate();
  }
}

module.exports = { Pool };
