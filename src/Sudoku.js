
let Actions = require(".//Actions");
let Algebra = require(".//Algebra");
let GraphicAlgebra = require(".//GraphicAlgebra");
let Anima = require(".//Anima");
let Button = require(".//Button");
let Waypoint = require(".//Waypoint");
let Util = require(".//Util");
let Vec = require(".//Vec");
let EasingFn = require(".//EasingFn");
let Grid = require(".//Grid");
let Layout = require(".//Layout");
let Block = require(".//Block");
let Keyboard = require(".//Keyboard");
let Keymap = require(".//Keymap");
let SlideContent = require(".//SlideContent");
let PixiUtil = require(".//PixiUtil");
let PIXI = require("./pixi")
let Bouton = require(".//Bouton");
let Table = require(".//Table");
let TextProp = require(".//TextProp");
let InputDialog = require(".//InputDialog");
let Highscore = require(".//Highscore");
let HighscoreDialog = require(".//HighscoreDialog");
let Sound = require(".//Sound");
let UI = require(".//UI");
let SlideDialog = require(".//SlideDialog");

let MonsterSprites = require("./MonsterSprites");

let Backgrounds = require(".//Backgrounds");
let GridTiles = require(".//GridTiles");
let SudokuGen = require(".//SudokuGen");

let images = {
    tile: GridTiles.get("ground_01.png"),
    background: Backgrounds.dir + "/industrial-background.jpg",
}

function formatTime(diff) {
    let mins = Util.leftpad(diff.getMinutes(), 2, "0");
    let secs = Util.leftpad(diff.getSeconds(), 2, "0");
    return `${mins}:${secs}`;
}

let FIXED = Symbol();

// TODO for the shitty night:
// add menus for other games
// add button for showing the tables
// bonus if you can add some onscreen controllers
// I've still got a crapton of fucking work to do

let algebra = Algebra.new({
    table: [
        ["1"],
        ["2"],
        ["3"],
        ["4"],
        ["5"],
        ["6"],
        ["7"],
        ["8"],
        ["9"],
    ],
});

function blockSize(size) {
    let cols = Math.ceil(Math.sqrt(size));
    let rows = Math.floor(size / cols);
    return { cols, rows };
}

function blockPos(size, { x, y }) {
    // 4, 2*2
    // 6, 3*2
    // 9, 3*3
    let { cols, rows } = blockSize(size);
    //let f = n => half*Math.floor(n/half);
    return {
        x: cols * Math.floor(x / cols),
        y: rows * Math.floor(y / rows),
    };
}

let M = {
    create({
        gameStage,
        resources,
        x = 0, y = 0,
        speed = 900,
        stretch = .8,
        interactive,
        alpha = 0.8,
        onGameOver = () => { },
    } = {}) {

        gameStage.setBackground(images.background);
        let tileSize = 45;
        let tileSpace = 2;


        let size = 6;
        let tileMap = _ => PIXI.Texture.from(images.tile);
        let highscore = Highscore.new({
            name: "sudoku",
            length: 5,
            desc: false,
        });
        let self = {
            highscore,
            gameStage,
            resources,
            keys: {
                left: Keyboard(37),
                up: Keyboard(38),
                right: Keyboard(39),
                down: Keyboard(40),
            },
            ticker: new PIXI.ticker.Ticker(),
            initialized: false,
            releasing: false,
            running: false,
            timerId: null,
            lastDir: { x: 0, y: 0 },
            actions: Actions.new({ throttle: 350 }),
            gridArgs: {
                size,
                tileSize, tileSpace,
                x, y, tileMap, speed, stretch, alpha,
            },
            fixed: {},
        };

        return self;
    },

    showBorders(self) {
        let { gridArgs, grid } = self;
        let { size } = gridArgs;
        let bs = blockSize(size);
        for (let y = 0; y < size; y += bs.rows) {
            for (let x = 0; x < size; x += bs.cols) {
                grid.surroundBorder(Vec.range(
                    { x, y }, { x: x + bs.cols - 1, y: y + bs.rows - 1 },
                ), { color: 0xdd4444, alpha: 1.0 });
            }
        }
    },

    createHandler(self, s, copy = true) {
        let dragging = false;
        let sprite;
        s.pointerdown = function(e) {
            if (sprite)
                sprite.destroy();
            sprite = new PIXI.Sprite(s.texture);
            self.createdSprites.push(sprite);
            dragging = true;
            sprite.setParent(self.gameStage.world);
            //s.parent.addChild(sprite);
            let p = e.data.global;
            sprite.x = p.x - sprite.width / 2;
            sprite.y = p.y - sprite.height / 2;
            console.log(sprite.x, sprite.y);
            sprite.width = s.width;
            sprite.height = s.height;
            sprite.alpha = 0.4;
        }
        s.pointermove = function(e) {
            if (!dragging)
                return;

            let { grid } = self;
            let p = e.data.global;
            sprite.x = p.x - sprite.width / 2;
            sprite.y = p.y - sprite.height / 2;
            let [gpos] = Util.nulla(grid.globalToGridPos(p));
            grid.clearHighlights();
            if (gpos) {
                grid.hightlightTiles([gpos]);
            }
        }
        s.pointerupoutside = function(e) {
            if (Math.random() < 0.5)
                Sound.play("mons1")
            else
                Sound.play("mons2")
            let { grid } = self;
            dragging = false; let p = e.data.global;
            let [gpos] = Util.nulla(grid.globalToGridPos(p));
            grid.clearHighlights();

            if (gpos && !M.isReplaceable(self, gpos)) {
                let fixedSprite = grid.spriteAt(gpos);
                if (fixedSprite)
                    Anima.shake(sprite, { start: 0 });
            }

            let valid = false;
            if (gpos && M.isReplaceable(self, gpos)) {
                if (copy) {
                    let { x, y } = gpos;
                    grid.removeSprite({ x, y }, true);
                    Anima.fade(sprite, { end: 1 });
                    grid.setSprite({ sprite, x, y });
                    valid = M.checkTiles(self);
                    M.createHandler(self, sprite, false);
                    sprite.interactive = true;
                    sprite.buttonMode = true;
                    sprite = null;
                } else if (!Vec.equals(gpos, grid.spritePos(s))) {
                    let { x, y } = gpos;
                    grid.removeSprite({ x, y }, true);
                    Anima.fade(s, { end: 1 });
                    if (!s._destroyed)
                        grid.setSprite({ sprite: s, x, y });
                    valid = M.checkTiles(self);
                    sprite.destroy();
                    sprite = null;
                } else if (sprite) {
                    sprite.destroy();
                }
            } else if (sprite) {
                if (copy) {
                    sprite.setParent(s.parent);
                    sprite.x -= s.parent.x;
                    sprite.y -= s.parent.y;
                    let sprite_ = sprite;
                    Anima.move(sprite_, { end: s })
                        .then(() => {
                            if (sprite_)
                                sprite_.destroy();
                            if (sprite_ == sprite)
                                sprite = null;
                        });
                } else {
                    grid.removeSprite(sprite);
                    grid.removeSprite(s);
                    Anima.fade(sprite, { end: 0 });
                    Anima.fade(s, { end: 0 });
                }
            }
            if (valid && grid.isFull()) {
                M.gameWin(self);
            }
        }
        s.pointerup = s.pointerupoutside;
    },

    isReplaceable(self, pos) {
        let sprite = self.grid.spriteAt(pos);
        if (sprite && sprite[FIXED]) {
            return false;
        }
        return true;
    },

    generatePuzzle(self, size) {
        // Issue #1: the old greedy filler could strand a value with no
        // legal slot left, leaving a board that no legal filling can ever
        // complete. SudokuGen fills the whole grid with a valid solution
        // using randomized backtracking, so any puzzle carved out of the
        // result is guaranteed to be solvable.
        return SudokuGen.generatePuzzle(size);
    },

    createGrid(self, size) {
        if (self.grid) {
            self.grid.destroy({ children: true });
        }

        let { gridArgs } = self;
        gridArgs.size = size;
        gridArgs.rows = size;
        gridArgs.cols = size;
        let tileSize = self.gameStage.ui.width / 15;
        let grid = Grid.new(Object.assign(gridArgs, {
            tileSize,
        }));

        self.grid = grid;
        self.gameStage.add(grid);
        grid.visible = true;
        Layout.centerOf({}, self.gameStage.world, grid);

        M.generatePuzzle(self, size).forEach((elem, i) => {
            let { x, y } = grid.toXY(i);
            // TODO: temporary fix
            if (Math.random() < 0.5)
                return;
            let sprite = self.algebra.createSprite(elem);
            sprite[FIXED] = true;
            grid.setSprite({
                x, y, sprite,
            });
        });

        {
            let sprite = grid.tileAt({ x: 0, y: 0 });
            let elemSprites = self.algebra.createAllSprites().slice(0, size);
            let blah = Layout.col({
                stretch: false,
                center: true,
                width: tileSize * .9,
                height: tileSize * .9,
            }, ...elemSprites);
            Layout.leftOf({ align: "left" }, self.grid, blah);
            elemSprites.forEach(s => {
                s.interactive = true;
                s.buttonMode = true;
                M.createHandler(self, s);
            });
            self.panel = blah;
        }
        M.showBorders(self);
    },

    init(self) {
        if (self.initialized)
            return;
        self.initialized = true;
        self.createdSprites = [];
    },

    isFixed(self, { x, y }) {
        let sprite = self.grid.spriteAt({ x, y });
        if (sprite)
            return sprite[FIXED];
    },

    onTileClick(self, { x, y }) {
        let sprite = self.grid.spriteAt({ x, y });
        if (sprite[FIXED]) {
            Anima.shake(sprite, { start: 0 });
            return;
        }

        let { grid } = self;
        self.grid.removeSprite({ x, y }, true);
        M.checkTiles(self);
        return;
        //if (M.isFixed(self, {x,y}) {
        //    let sprite = grid.spriteAt({x, y});
        //    Anima.shake(sprite, { start: 0 });
        //    return;
        //}

        //let prevSprite = self.grid.spriteAt({x, y});
        //let alg = self.algebra;
        //let elem = null;
        //let valid;
        //if (prevSprite) {
        //    prevSprite.destroy();
        //    self.grid.removeSprite({x, y});
        //    let elem = alg.getElem(prevSprite);
        //    elem = Util.nextItem(alg.getElems().slice(0, self.gridArgs.size), elem);

        //    if (elem) {
        //        let sprite = self.algebra.createSprite(elem);
        //        self.grid.setSprite({sprite, x, y});
        //    }

        //    valid = M.checkTiles(self, {x, y});
        //} else {
        //    let sprite = self.algebra.createSprite(alg.getElems()[0]);
        //    self.grid.setSprite({sprite, x, y});
        //    valid = M.checkTiles(self, {x, y});
        //}

        //if (valid && self.grid.isFull()) {
        //    grid.setInteractive(false);
        //    self.grid.eachSprite(sprite => {
        //        Anima.vibrate(sprite, {
        //            start: 0,
        //            end: 0.7,
        //            seconds: 0.5,
        //        });
        //        Anima.shake(sprite, {
        //            start: 0,
        //            end: Math.PI,
        //            seconds: 2,
        //        });
        //    });
        //}
    },

    checkTiles(self) {
        let { grid } = self;
        function match(sprite1, sprite2) {
            return sprite1 && sprite2 &&
                sprite1.texture == sprite2.texture &&
                sprite1 != sprite2;
        }
        function rowMatch(x, y, sprite) {
            let result = [];
            // This assumes that the grid is traversed from left,top to right,bottom.
            // It skips checking positions before it for efficiency.
            x++;
            for (; x < grid.cols; x++) {
                let sprite_ = grid.spriteAt({ x, y });
                if (match(sprite, sprite_))
                    result.push({ x, y });
            }
            return result;
        }
        function colMatch(x, y, sprite) {
            let result = [];
            y++;
            for (; y < grid.cols; y++) {
                let sprite_ = grid.spriteAt({ x, y });
                if (match(sprite, sprite_))
                    result.push({ x, y });
            }
            return result;
        }
        function blockMatch(x, y, sprite) {
            let result = [];
            let size = self.grid.rows / 2;
            let bsize = blockSize(size * 2);
            let bpos = blockPos(size * 2, { x, y });

            for (; x < bpos.x + bsize.cols; x++) {
                for (let y_ = bpos.y; y_ < bpos.y + bsize.rows; y_++) {
                    let sprite_ = grid.spriteAt({ x, y: y_ });
                    if (match(sprite, sprite_)) {
                        result.push({ x, y: y_ });
                    }
                    //grid.hightlightTiles([{x,y: y_}], 0x0000aa);
                }
            }
            return result;
        }

        grid.clearHighlights();

        let valid = true;
        for (let y = 0; y < grid.rows; y++) {
            for (let x = 0; x < grid.cols; x++) {
                let sprite = grid.spriteAt({ x, y });
                if (!sprite)
                    continue;

                let row = rowMatch(x, y, sprite);
                if (row.length > 0) {
                    valid = false;
                    row.push({ x, y });
                    grid.hightlightTiles(row, 0xaa0000, true);
                }

                let col = colMatch(x, y, sprite);
                if (col.length > 0) {
                    valid = false;
                    col.push({ x, y });
                    grid.hightlightTiles(col, 0x00aa00, true);
                }

                let block = blockMatch(x, y, sprite);
                if (block.length > 0) {
                    valid = false;
                    block.push({ x, y });
                    grid.hightlightTiles(block, 0xee0044, true);
                }
            }
        }
        return valid;
    },

    checkTiles2(self, pos) {
        let { grid } = self;

        let row = grid.getRow(pos.y, false);
        let col = grid.getColumn(pos.x, false);

        let sprite = self.grid.spriteAt(pos);
        if (!sprite)
            return;

        grid.clearHighlights(row);
        grid.clearHighlights(col);

        let alg = self.algebra;
        let elem = alg.getElem(sprite);
        row = row.filter(pos_ => {
            let sprite_ = grid.spriteAt(pos_);
            //return elem == alg.getElem(sprite_) && sprite != sprite_;
            return elem == alg.getElem(sprite_);

        });
        col = col.filter(pos_ => {
            let sprite_ = grid.spriteAt(pos_);
            return elem == alg.getElem(sprite_);

        });

        if (row.length > 1)
            self.grid.hightlightTiles(row, 0xff8888);
        if (col.length > 1)
            self.grid.hightlightTiles(col, 0xff8888);
    },

    createAlgebra(self) {
        let { resources } = self;
        let factories = [MonsterSprites.new()];
        let sprites = factories.reduce((ctors, factory) => {
            return ctors.concat(factory.getConstructors(resources));
        }, []);
        Util.shuffle(sprites);

        let galge = GraphicAlgebra.new({
            algebra,
            textures: Object.assign(
                Util.randomPair(algebra.elems, sprites),
                {
                    equals: resources["equals"].texture,
                }
            )
        });
        self.algebra = galge;
    },

    setupHelpDialog(self) {
        let { gameStage } = self;
        gameStage.showHelp = () => {
            gameStage.hideMenuBar();
            M.pause(self);
            let ui = UI.new();
            let {
                img,
                fill, size, map, center, centerX, left, top, right, bottom,
                row, col, textBig, text, textSmall, minWidth, fillX,
                and, btn, slide, root, btnImg,
            } = ui.funcs();

            let path = "static/images/help/sudoku/";
            let videoSize = {
                width: 220,
                height: 150,
            }
            let videos = {
                "gameplay": PixiUtil.loadVideo(path + "gameplay.mp4", videoSize),
                "conflicts": PixiUtil.loadVideo(path + "conflicts.mp4", videoSize),
            }
            let slideDialog = SlideDialog.new({
                title: "Help",
                items: [
                    ui.build(_ => row(
                        videos.gameplay,
                        text(`
                            |Controls:
                            |Click and drag the items on the left
                            |into the board. The items added can 
                            |also be moved again by click and 
                            |dragging them again.
                            `),
                    )),
                    ui.build(_ => row(
                        videos.conflicts,
                        text(`
                            |Gameplay: (slight variation on sudoku)
                            |Complete the grid without having
                            |a repeated item in 
                            |any row, column or sub-block.
                            |The highlighted tiles indicate
                            |a repeated or conflicting item.
                            `),
                    )),
                ],
                closed: () => {
                    M.resume(self);
                    for (let [_, vid] of Object.entries(videos))
                        vid.destroy(true);
                    gameStage.showMenuBar();
                }
            });
            gameStage.addUI(slideDialog);
            Table.Align.center(slideDialog);
            Anima.fade(slideDialog, { start: 0, end: 1 });
        }
    },

    newGame(self, size = 4) {
        M.init(self);
        M.createAlgebra(self);
        M.createGrid(self, size);
        M.createButtons(self);
        M.checkTiles(self);

        self.startTime = +new Date();
        M.setupTextScore(self);
        M.createPlayMenu(self);
        self.gameStage.showMenuBar();

        self.loop = Util.loop(_ => {
            self.textScore.value = +new Date();
        });
        M.setupHelpDialog(self);
    },

    setupTextScore(self) {
        let text = TextProp.new({
            label: "time",
            val: +new Date(),
            format: val => formatTime(new Date(val - self.startTime)),
        });
        self.gameStage.addChild(text);
        let fn = Table.Align.funcs;
        Table.Align.apply(text, self.gameStage.world, Util.compose(
            fn.centerX,
            fn.bottom,
        ), { outside: false, isContained: true });
        text.y -= text.height / 4;
        self.textScore = text;
    },

    createButtons(self) {
        let clearBtn = Bouton.create({
            text: "clear",
            fontSize: 15,
            fgStyle: {
                normal: 0xffffff,
            },
            bgStyle: {
                normal: 0x333333,
            },
        });
        clearBtn.pointerdown = () => {
            M.clearSprites(self);
        }
        let fn = Table.Align.funcs;
        self.grid.addChild(clearBtn);
        Table.Align.apply(clearBtn, self.grid, Util.compose(
            fn.bottom,
            fn.left,
        ), { outside: false, isContained: true, marginY: -10 });
    },

    async gameWin(self) {
        self.loop.stop();
        let score = M.getScore(self);

        let grid = self.grid;
        Anima.fade(self.panel, { end: 0 });
        let ps = [];
        grid.eachSprite((s, x, y) => {
            s.interactive = false;
            setTimeout(() => {
                ps.push(Anima.boom(s));
            }, (y * grid.cols + x) * 100);
        });
        await Promise.all(ps);
        M.createGameWinMenu(self);
        if (self.highscore.isHighscore(score)) {
            self.highscore.addEntry({
                score,
                time: formatTime(new Date(score)),
            });
        }
    },

    getScore(self) {
        let d = new Date() - self.startTime;
        return d;
    },

    createGameWinMenu(self) {
        let { gameStage } = self;
        gameStage.createMenu({
            title: "Puzzle completed",
            showBg: false,
            textStyle: {
                fill: 0xdd9090,
                fontSize: 60,
            },
            onShow: () => {
                M.pause(self);
            },
            onHide: () => {
                M.resume(self);
            },
        }, {
                "Back": () => {
                    M.stop(self);
                    M.start(self);
                },
            });
    },

    start(self) {
        M.init(self);
        M.createMainMenu(self);
    },

    createMainMenu(self) {
        let { gameStage } = self;
        let menu = gameStage.createMenu({
            title: "Sudoku",
            showBg: false,
            textStyle: {
                fill: 0x00aa00,
                fontSize: 130,
            },
        }, {
                "New Game": () => {
                    M.createSubMenu(self);
                },
                "Highscore": () => {
                    Anima.slideOut(menu, { fade: 1 });
                    let hsdialog = HighscoreDialog.new({
                        excl: { "score": true },
                        data: self.highscore.data,
                        button: {
                            fontSize: 18,
                            text: "back",
                            tap: async () => {
                                Layout.center({}, menu);
                                Anima.slideIn(menu, { fade: 1 });
                                await Anima.slideOut(hsdialog, { fade: 1 });
                                hsdialog.destroy(true);
                            },
                        },
                    });
                    Anima.fade(hsdialog, { end: 1, start: 0 });
                    gameStage.add(hsdialog);
                    Table.Align.center(hsdialog);
                },
                "Exit": () => {
                    gameStage.exitModule();
                },
            });
    },

    createSubMenu(self) {
        let { gameStage } = self;
        gameStage.createMenu({
            title: "Select board size",
            showBg: false,
            textStyle: {
                fill: 0x00aa00,
                fontSize: 50,
            },
        }, {
                "9x9": () => { M.newGame(self, 9) },
                "6x6": () => { M.newGame(self, 6) },
                "4x4": () => { M.newGame(self, 4) },
            });
    },

    createPlayMenu(self) {
        let { gameStage } = self;
        gameStage.createMenu({
            hide: true,
            title: "",
            showBg: false,
            textStyle: {
                fill: 0x990000,
                fontSize: 50,
            },
            onShow: () => {
                M.pause(self);
            },
            onHide: () => {
                M.resume(self);
            },
        }, {
                "Resume": () => {
                    gameStage.hideMenu();
                },
                "Quit": () => {
                    M.stop(self);
                    M.start(self);
                },
            });
    },

    stop(self) {
        self.gameStage.clearWorld();
        if (self.panel)
            self.panel.destroy({ children: true });
        if (self.grid) {
            self.grid.destroy({ children: true });
        }
        for (let s of self.createdSprites) {
            s.destroy();
        }
        if (self.clearBtn) {
            self.clearBtn.destroy({ children: true });
        }

        if (self.loop)
            self.loop.stop();
        if (self.textScore) {
            self.textScore.destroy();
            self.textScore = null;
        }

        self.createdSprites.splice(0);
        M.unlistenKeys(self);
        self.actions.stop();
    },

    resume(self) {
        M.listenKeys(self);
        if (self.grid) {
            // TODO: allow disabling interactivity
            //self.grid.setInteractive(false);
        }
    },
    pause(self) {
        M.unlistenKeys(self);
        if (self.grid) {
            self.grid.interactive = false;
        }
    },

    clearSprites(self) {
        let { grid } = self;
        grid.eachSprite(function(sprite, x, y) {
            if (!M.isFixed(self, { x, y })) {
                grid.clearHighlights();
                grid.removeSprite({ x, y });
                sprite.destroy();
            }
        });
    },

    moveUp(self) {
        self.lastDir = { x: 0, y: -1 };
        return self.actions.add(_ => self.grid.dropVertical({ dir: -1 }));
    },

    moveLeft(self) {
        self.lastDir = { x: -1, y: 0 };
        return self.actions.add(_ => self.grid.dropHorizontal({ dir: -1 }));
    },

    moveRight(self) {
        self.lastDir = { x: 1, y: 0 };
        return self.actions.add(_ => self.grid.dropHorizontal({ dir: 1 }));
    },

    moveDown(self) {
        self.lastDir = { x: 0, y: 1 };
        return self.actions.add(_ => self.grid.dropVertical({ dir: 1 }));
    },

    randomize(self, size = 6) {
        let { algebra, grid } = self;
        let filled = {};
        let retries = 128;

        let elems = algebra.getElems().slice(0, size);
        Util.remove(elems, algebra.algebra.identity);
        Util.shuffle(elems);
        let count = elems.length;

        self.fixed = {};
        let n;
        for (n = 0; n < count; n++) {

            let elem = elems[n];

            let [_, i] = Util.randomSelect(grid.tiles, filled, false);
            if (i == null)
                return false;

            filled[i] = true;
            filled[elem] = true;
            self.fixed[i] = true;
            let { x, y } = grid.toXY(i);
            if (self.grid.hasSprite({ x, y })) {
                n--;
                retries--;
                if (retries <= 0)
                    break;
            } else {
                let sprite = algebra.createSprite(elem);
                grid.setSprite({ x, y, sprite });
                sprite.buttonMode = true;
            }
        }
        return n == count;
    },

    combineElements(self) {
    },

    listenKeys(self) {
        for (let key of Object.values(self.keys)) {
            key.listen();
        }
    },
    unlistenKeys(self) {
        for (let key of Object.values(self.keys)) {
            key.unlisten();
        }
    },

}

M.new = Util.constructor(M);
module.exports = M;


