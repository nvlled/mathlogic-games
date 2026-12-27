// test/sudoku-gen-test.js
//
// Regression test for issue #1 ("puzzle generation ... creates a puzzle
// that is unsolvable").
//
//   node test/sudoku-gen-test.js
//
// For every board size the game offers (4x4, 6x6, 9x9) this checks that
// SudokuGen.generatePuzzle:
//
//   1. fills every cell with a value in 1..size,
//   2. never repeats a value in a row, column or block,
//   3. still admits a legal completion after createGrid's random
//      "if (Math.random() < 0.5) return" clue drop, i.e. the puzzle the
//      player actually sees is always solvable.

let SudokuGen = require("../src/SudokuGen");

function checkComplete(puzzle, size) {
    let { cols, rows } = SudokuGen.blockSize(size);
    let nblocksX = size / cols;
    for (let i = 0; i < puzzle.length; i++) {
        let v = puzzle[i];
        if (!(v >= 1 && v <= size))
            return `cell ${i} out of range: ${v}`;
    }
    let seen;
    for (let y = 0; y < size; y++) {
        seen = new Set();
        for (let x = 0; x < size; x++) {
            let v = puzzle[y * size + x];
            if (seen.has(v))
                return `duplicate ${v} in row ${y}`;
            seen.add(v);
        }
    }
    for (let x = 0; x < size; x++) {
        seen = new Set();
        for (let y = 0; y < size; y++) {
            let v = puzzle[y * size + x];
            if (seen.has(v))
                return `duplicate ${v} in column ${x}`;
            seen.add(v);
        }
    }
    for (let by = 0; by < size; by += rows) {
        for (let bx = 0; bx < size; bx += cols) {
            seen = new Set();
            for (let y = by; y < by + rows; y++) {
                for (let x = bx; x < bx + cols; x++) {
                    let v = puzzle[y * size + x];
                    if (seen.has(v))
                        return `duplicate ${v} in block (${bx},${by})`;
                    seen.add(v);
                }
            }
        }
    }
    return null;
}

// MRV backtracking solver: does this partial board admit ANY completion?
function isSolvable(puzzle, size) {
    let { cols, rows } = SudokuGen.blockSize(size);
    let nblocksX = size / cols;
    let full = (1 << size) - 1;
    let grid = puzzle.slice();
    let usedR = new Array(size).fill(0);
    let usedC = new Array(size).fill(0);
    let usedB = new Array(nblocksX * (size / rows)).fill(0);
    let bid = (x, y) => ((y / rows) | 0) * nblocksX + ((x / cols) | 0);

    for (let i = 0; i < grid.length; i++) {
        if (grid[i] == null)
            continue;
        let x = i % size, y = (i / size) | 0;
        let bit = 1 << (grid[i] - 1);
        let b = bid(x, y);
        if ((usedR[y] | usedC[x] | usedB[b]) & bit)
            return false; // direct conflict
        usedR[y] |= bit;
        usedC[x] |= bit;
        usedB[b] |= bit;
    }

    let solve = () => {
        let best = -1, bestCands = 0, bestN = size + 1;
        for (let i = 0; i < grid.length; i++) {
            if (grid[i] != null)
                continue;
            let x = i % size, y = (i / size) | 0;
            let cands = full & ~(usedR[y] | usedC[x] | usedB[bid(x, y)]);
            if (cands === 0)
                return false;
            let n = 0;
            for (let c = cands; c; c &= c - 1)
                n++;
            if (n < bestN) {
                best = i;
                bestCands = cands;
                bestN = n;
                if (n === 1)
                    break;
            }
        }
        if (best < 0)
            return true;
        let x = best % size, y = (best / size) | 0;
        let b = bid(x, y);
        for (let c = bestCands; c; c &= c - 1) {
            let bit = c & -c;
            grid[best] = Math.log2(bit) + 1;
            usedR[y] |= bit;
            usedC[x] |= bit;
            usedB[b] |= bit;
            if (solve())
                return true;
            usedR[y] &= ~bit;
            usedC[x] &= ~bit;
            usedB[b] &= ~bit;
            grid[best] = null;
        }
        return false;
    };
    return solve();
}

let TRIALS = 200;
let failures = 0;
for (let size of [4, 6, 9]) {
    let t0 = Date.now();
    for (let trial = 0; trial < TRIALS; trial++) {
        let puzzle = SudokuGen.generatePuzzle(size);

        let err = checkComplete(puzzle, size);
        if (err) {
            failures++;
            console.error(`size ${size} trial ${trial}: ${err}`);
            continue;
        }

        // simulate createGrid's random clue drop
        let dropped = puzzle.map(v => (Math.random() < 0.5 ? null : v));
        if (!isSolvable(dropped, size)) {
            failures++;
            console.error(`size ${size} trial ${trial}: dropped puzzle is unsolvable`);
        }
    }
    console.log(`size ${size}: ${TRIALS} trials ok (${Date.now() - t0}ms)`);
}

if (failures) {
    console.error(`FAILED: ${failures} bad boards`);
    process.exit(1);
}
console.log("all trials passed");
