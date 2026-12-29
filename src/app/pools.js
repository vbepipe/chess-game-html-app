/*
  Background work. The jobs themselves are in core/jobs.js; this file starts workers and hands jobs to them.

  thinker  chooses the moves of the AI
  judge    looks at every position, for the sky, the strip, the commentary and hints
  gym      plays practice games and studies, on up to four processor cores
*/

/* The source code a worker needs. It is put together from the functions already on this page, so there is no second file to load. */
const HUMAN_SRC =
  `const HF=${HF},HC=${HC},H_DEPTHS=${JSON.stringify(H_DEPTHS)},HUMAN=${JSON.stringify(HUMAN)};\n` +
  [humanFeatures, humanCell, humanCells, humanLoad, humanScores, humanChoose].map(f => f.toString()).join('\n') +
  '\n';

/* What the promise of a job fails with when the job is no longer wanted. */
const DROPPED = new Error('dropped');

/* The address of that source code, and whether the browser turned out not to allow workers. */
let workerUrl = null;
let noWorkers = false;

/* Starts a worker. Where a host blocks workers, the same jobs run on this thread, between frames. */
function spawn() {
  if (!noWorkers) {
    try {
      if (!workerUrl) {
        workerUrl = URL.createObjectURL(
          new Blob(
            [
              HUMAN_SRC,
              ChessEngine.toString() +
                '\n' +
                workerMain.toString() +
                '\nworkerMain({post:m=>self.postMessage(m),on:f=>{self.onmessage=e=>f(e.data)}},ChessEngine);'
            ],
            { type: 'text/javascript' }
          )
        );
      }
      return new Worker(workerUrl);
    } catch (e) {
      noWorkers = true;
    }
  }
  const w = {
    onmessage: null,
    off: false,
    postMessage(m) {
      setTimeout(() => {
        if (!w.off) w.f(m);
      }, 30);
    },
    terminate() {
      w.off = true;
    }
  };
  workerMain(
    {
      post: m => !w.off && w.onmessage && w.onmessage({ data: m }),
      on: f => {
        w.f = f;
      }
    },
    ChessEngine
  );
  return w;
}

/* How long a new job waits for a worker that is busy with a dropped one, before another worker is started. */
const PATIENCE = 250;

/*
  A queue of jobs with a fixed number of workers.
  run(type, job, ev) resolves with the result; ev is called with progress reports on the way.
  drop() forgets every job, waiting or running; their promises fail with DROPPED.

  A worker is never ended while it is busy: Firefox can lose the whole tab that way. It finishes its job, and the
  answer to a dropped job is ignored.
*/
class Pool {
  constructor(n) {
    this.size = n;
    this.w = [];
    this.q = [];
    this.cb = {};
    this.id = 0;
    this.timer = 0;
  }

  /* Starts the workers when they are first needed. */
  open() {
    while (this.w.length < this.size) {
      const w = spawn();
      w.job = null;
      w.onerror = e => {
        if (e.preventDefault) e.preventDefault();
        this.refused();
      };
      w.onmessage = e => this.hear(w, e.data);
      this.w.push(w);
    }
  }

  /* A message from worker w: a progress report, or the end of its job. */
  hear(w, m) {
    const c = this.cb[m.id];
    if (m.ev) {
      if (c && c.ev) c.ev(m.ev);
      return;
    }
    delete this.cb[m.id];
    w.job = null;
    if (this.w.includes(w)) this.next();
    else w.terminate(); // it was replaced in the meantime
    if (!c) return;
    if (m.err) c.no(new Error(m.err));
    else c.ok(m.r);
  }

  /* Adds a job to the queue. */
  run(type, job, ev) {
    this.open();
    return new Promise((ok, no) => {
      const id = ++this.id;
      this.cb[id] = { ok, no, ev };
      this.q.push({ id, type, job });
      this.next();
    });
  }

  /* Gives waiting jobs to free workers. */
  next() {
    for (const w of this.w) {
      if (!w.job && this.q.length) {
        w.job = this.q.shift();
        w.postMessage(w.job);
      }
    }
    if (this.q.length && !this.timer && this.w.some(w => this.stale(w))) {
      this.timer = setTimeout(() => {
        this.timer = 0;
        if (!this.q.length) return;
        this.w = this.w.filter(w => !this.stale(w));
        this.open();
        this.next();
      }, PATIENCE);
    }
  }

  /* Is this worker busy with a job that nobody wants any more? */
  stale(w) {
    return !!w.job && !this.cb[w.job.id];
  }

  /* Some hosts block workers: start the lost jobs again without them. */
  refused() {
    const lost = this.w.map(w => w.job).filter(job => job && this.cb[job.id]);
    noWorkers = true;
    this.close();
    this.q.unshift(...lost);
    this.open();
    this.next();
  }

  /* Ends all workers at once. Only for workers that could not start, and for the stand-ins on this thread. */
  close() {
    this.w.forEach(w => {
      w.onmessage = w.onerror = null;
      w.terminate();
    });
    this.w = [];
  }

  /* Forgets every job. */
  drop() {
    const c = Object.values(this.cb);
    this.q = [];
    this.cb = {};
    if (noWorkers) this.close();
    c.forEach(x => x.no(DROPPED));
  }
}

/* The page itself and the thinker need a processor core each; the gym gets the rest, up to four. */
const cores = navigator.hardwareConcurrency || 4;
const thinker = new Pool(1);
const judge = new Pool(1);
const gym = new Pool(clamp(cores - 2, 1, 4));
