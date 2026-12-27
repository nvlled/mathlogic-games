// SudokuGen.js
//
// Randomized backtracking sudoku generator (issue #1).
//
// The old generator filled the grid greedily at random with no
// backtracking: whenever a value ran out of legal slots it just gave
// up on that cell, which could leave a board that no legal filling
// can ever complete (e.g. a column whose only missing value already
// appears in the row of its last empty cell).
//
// This version always fills the whole grid with a valid solution by
// trying values in random order and backtracking on dead ends, so any
// puzzle carved out of the result (see createGrid in Sudoku.js) is
// guaranteed to be solvable.

function blockSize(size) {
    let cols = Math.ceil(Math.sqrt(size));
    let rows = Math.floor(size / cols);
    return { cols, rows };
}

function blockPos(size, { x, y }) {
    let { cols, rows } = blockSize(size);
    return {
        x: cols * Math.floor(x / cols),
        y: rows * Math.floor(y / rows),
    };
}

// [1..n] in random order
function shuffledElems(n) {
    let xs = [];
    for (let i = 1; i <= n; i++)
        xs.push(i);
    for (let i = xs.length - 1; i > 0; i--) {
        let j = Math.floor(Math.random() * (i + 1));
        [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
}

let M = {
    blockSize,
    blockPos,

    generatePuzzle(size) {
        let puzzle = new Array(size * size).fill(null);
        let bs = blockSize(size);

        let canPlace = (x, y, elem) => {
            for (let i = 0; i < size; i++) {
                if (puzzle[y * size + i] == elem)
                    return false;
                if (puzzle[i * size + x] == elem)
                    return false;
            }
            let p = blockPos(size, { x, y });
            for (let by = p.y; by < p.y + bs.rows; by++) {
                for (let bx = p.x; bx < p.x + bs.cols; bx++) {
                    if (puzzle[by * size + bx] == elem)
                        return false;
                }
            }
            return true;
        };

        // Fill cell by cell in row-major order, trying values in random
        // order and backtracking on dead ends. Always yields a complete
        // valid grid.
        let fill = (i) => {
            if (i >= size * size)
                return true;
            let x = i % size;
            let y = Math.floor(i / size);
            for (let elem of shuffledElems(size)) {
                if (canPlace(x, y, elem)) {
                    puzzle[i] = elem;
                    if (fill(i + 1))
                        return true;
                    puzzle[i] = null;
                }
            }
            return false;
        };

        fill(0);
        return puzzle;
    },
};

module.exports = M;
