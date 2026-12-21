import { solvePuzzle } from './solver.js';
self.onmessage = e => { const { id, input } = e.data; self.postMessage({ id, result: solvePuzzle(input) }); };
