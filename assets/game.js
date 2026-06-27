const SIZE = 15;
    const BASE_CANVAS_W = 820;
    const BASE_CANVAS_H = 670;
    let BASE_HEX_SIZE = 28;
    let HEX_SIZE = 28;
    let HEX_W = Math.sqrt(3) * HEX_SIZE;
    let HEX_H = 2 * HEX_SIZE;
    let BASE_HEX_W = Math.sqrt(3) * BASE_HEX_SIZE;
    let BASE_HEX_H = 2 * BASE_HEX_SIZE;
    let mapOffsetX = 44;
    let mapOffsetY = 36;
    let MAP_OFFSET_X = 44;
    let MAP_OFFSET_Y = 36;
    let canvasCssWidth = BASE_CANVAS_W;
    let canvasCssHeight = BASE_CANVAS_H;
    let zoomScale = 1;
    let lastCanvasSize = "";
    let pointerState = null;
    let pinchState = null;
    const activePointers = new Map();
    const MIN_ZOOM_PC = 0.6;
    const MAX_ZOOM_PC = 2.2;
    const MIN_ZOOM_TOUCH = 0.7;
    const MAX_ZOOM_TOUCH = 2.5;
    const MAX_UNIT_COUNT = 10;
    const SAVE_KEY = "frontline-hex-15-save-v1";
    const terrainDefs = {
      plain: { name: "平地", move: 1, defense: 0, icon: "", passable: true },
      forest: { name: "森", move: 2, defense: 10, icon: "", passable: true },
      city: { name: "都市", move: 1, defense: 20, icon: "都", passable: true, repair: { count: 1 } },
      factory: { name: "工場", move: 1, defense: 15, icon: "工", passable: true, repair: { count: 2 } },
      hq: { name: "司令部", move: 1, defense: 25, icon: "旗", passable: true, repair: { count: 2 } },
      mountain: { name: "山", move: Infinity, defense: 30, icon: "山", passable: false },
      river: { name: "川", move: Infinity, defense: 0, icon: "", passable: false },
      bridge: { name: "橋", move: 1, defense: 0, icon: "橋", passable: true }
    };

    const unitDefs = {
      infantry: { name: "歩兵", short: "歩", hp: 80, move: 3, attack: 15, defense: 5, range: 1, sight: 2, cost: 100, vehicle: false },
      tank: { name: "戦車", short: "戦", hp: 100, move: 4, attack: 35, defense: 20, range: 1, sight: 3, cost: 300, vehicle: true },
      heavyTank: { name: "重戦車", short: "重", hp: 140, move: 3, attack: 50, defense: 35, range: 1, sight: 3, cost: 600, vehicle: true, heavy: true },
      artillery: { name: "自走砲", short: "砲", hp: 75, move: 3, attack: 40, defense: 10, range: 3, minRange: 2, sight: 4, cost: 400, vehicle: true }
    };
    const factionUnitStats = {
      blue: {
        infantry: { name: "西側歩兵", short: "西歩", attack: 16, defense: 5, move: 3, range: 1, sight: 2, cost: 110 },
        tank: { name: "西側戦車", short: "西戦", attack: 38, defense: 22, move: 4, range: 1, sight: 3, cost: 330 },
        heavyTank: { name: "西側重戦車", short: "西重", attack: 55, defense: 38, move: 3, range: 1, sight: 3, cost: 660 },
        artillery: { name: "西側自走砲", short: "西砲", attack: 42, defense: 12, move: 3, range: 2, minRange: 1, sight: 2, cost: 440 }
      },
      red: {
        infantry: { name: "東側歩兵", short: "東歩", attack: 15, defense: 4, move: 3, range: 1, sight: 2, cost: 90 },
        tank: { name: "東側戦車", short: "東戦", attack: 35, defense: 20, move: 4, range: 1, sight: 3, cost: 280 },
        heavyTank: { name: "東側重戦車", short: "東重", attack: 50, defense: 35, move: 3, range: 1, sight: 3, cost: 570 },
        artillery: { name: "東側自走砲", short: "東砲", attack: 39, defense: 10, move: 3, range: 2, minRange: 1, sight: 2, cost: 380 }
      }
    };
    const producibleTypes = ["infantry", "tank", "heavyTank", "artillery"];
    const teamName = { blue: "青軍", red: "赤軍", neutral: "中立" };

    let state;
    let selectedId = null;
    let selectedFacilityKey = null;
    let hoveredHex = null;
    let reachable = new Map();
    let attackable = new Set();
    let logLines = [];
    let gameState = "title";
    let titleAnimId = null;
    let audioContext = null;
    let sfxSettings = loadSfxSettings();
    let lastMove = null;

    const boardEl = document.getElementById("board");
    const ctx = boardEl.getContext("2d");
    const boardWrapEl = document.querySelector(".board-wrap");
    const infoEl = document.getElementById("info");
    const terrainInfoEl = document.getElementById("terrainInfo");
    const logEl = document.getElementById("log");
    const unitListEl = document.getElementById("unitList");
    const productionEl = document.getElementById("production");
    const toastEl = document.getElementById("toast");
    const turnMessageEl = document.getElementById("turnMessage");
    const captureBtn = document.getElementById("captureBtn");
    const undoMoveBtn = document.getElementById("undoMoveBtn");
    const cancelBtn = document.getElementById("cancelBtn");
    const zoomInBtn = document.getElementById("zoomIn");
    const zoomOutBtn = document.getElementById("zoomOut");
    const battleModalEl = document.getElementById("battleModal");
    const battleContentEl = document.getElementById("battleContent");
    const battleCloseBtn = document.getElementById("battleClose");
    const battleSkipEl = document.getElementById("battleSkip");
    const titleScreenEl = document.getElementById("titleScreen");
    const titleCanvasEl = document.getElementById("titleCanvas");
    const titleCtx = titleCanvasEl.getContext("2d");
    const titlePanelEl = document.getElementById("titlePanel");
    const resultScreenEl = document.getElementById("resultScreen");
    const resultTitleEl = document.getElementById("resultTitle");
    const resultReasonEl = document.getElementById("resultReason");
    const exitDialogEl = document.getElementById("exitDialog");
    const exitGameBtn = document.getElementById("exitGame");
    let battleCloseResolver = null;

    function makeMap() {
      const map = Array.from({ length: SIZE }, (_, y) => Array.from({ length: SIZE }, (_, x) => makeCell(x, y, "plain")));
      placeTerrainSet(map, "forest", [
        [5,0],[6,0],[5,1],[6,1],[1,2],[5,2],[6,2],[13,2],
        [1,3],[13,3],[1,4],[2,4],[12,4],[13,4],
        [0,6],[14,6],[0,8],[14,8],
        [1,10],[2,10],[12,10],[13,10],[1,11],[13,11],[10,12],[11,12],[10,13],[11,13],
        [3,12],[4,12],[3,13],[11,2],[12,2]
      ]);
      placeTerrainSet(map, "mountain", [
        [8,0],[8,1],[8,2],[9,2],[10,2],
        [3,4],[3,5],[4,4],
        [10,4],[11,4],[10,5],[11,5],
        [0,7],[14,7],
        [4,9],[5,9],[4,10],
        [8,10],[9,10],[8,11],
        [5,12],[6,12],[7,12],[8,12],[6,13],[6,14]
      ]);
      placeCentralRiver(map);
      placeFacilities(map);
      return map;
    }

    function makeCell(x, y, type) {
      return { x, y, type, owner: "neutral", capture: 0, captureTeam: null, captureDurability: 10, captureDurabilityMax: 10, capturePendingOwner: null, captureInProgressBy: null };
    }

    function placeTerrainSet(map, type, points) {
      for (const [x, y] of points) {
        if (map[y]?.[x]) map[y][x].type = type;
      }
    }

    function placeCentralRiver(map) {
      const riverPath = [[0,7],[1,7],[2,7],[3,7],[4,7],[5,7],[6,7],[7,7],[8,7],[9,7],[10,7],[11,7],[12,7],[13,7],[14,7]];
      const bridgePositions = [[3,7],[7,7],[11,7]];
      placeTerrainSet(map, "river", riverPath);
      placeTerrainSet(map, "bridge", bridgePositions);
    }

    function placeFacilities(map) {
      const facilities = [
        [0,0,"hq","blue"], [2,2,"city","blue"], [1,4,"factory","blue"], [4,5,"city","blue"],
        [3,2,"city","neutral"], [2,12,"city","neutral"], [11,2,"city","neutral"], [11,12,"city","neutral"],
        [2,6,"city","neutral"], [5,6,"city","neutral"], [7,5,"factory","neutral"], [8,8,"factory","neutral"], [10,8,"city","neutral"], [12,8,"city","neutral"], [6,10,"city","neutral"],
        [10,11,"city","red"], [12,12,"city","red"], [13,10,"factory","red"], [14,14,"hq","red"]
      ];
      for (const [x, y, type, owner] of facilities) {
        Object.assign(map[y][x], makeCell(x, y, type), { owner });
      }
    }

    function newState() {
      return {
        map: makeMap(),
        units: [
          unit("blue", "infantry", 1, 0),
          unit("blue", "tank", 0, 2),
          unit("blue", "artillery", 2, 1),
          unit("blue", "infantry", 4, 6),
          unit("blue", "tank", 1, 4),
          unit("blue", "heavyTank", 2, 3),
          unit("red", "infantry", 13, 14),
          unit("red", "tank", 13, 13),
          unit("red", "artillery", 12, 13),
          unit("red", "infantry", 11, 11),
          unit("red", "tank", 13, 10),
          unit("red", "heavyTank", 12, 11)
        ],
        active: "blue",
        turn: 1,
        money: { blue: 700, red: 800 },
        pendingProductions: [],
        sfxSettings: { ...sfxSettings },
        locked: false,
        animatingId: null,
        levelEffects: [],
        gameOver: false
      };
    }

    function unit(team, type, x, y) {
      const def = unitStatsFor(team, type);
      return {
        id: `${team}-${type}-${Math.random().toString(36).slice(2, 9)}`,
        team,
        type,
        x,
        y,
        hp: def.hp,
        count: MAX_UNIT_COUNT,
        maxCount: MAX_UNIT_COUNT,
        level: 1,
        xp: 0,
        exp: 0,
        moved: false,
        attacked: false,
        captured: false,
        hasMoved: false,
        hasAttacked: false,
        hasCaptured: false,
        hasActed: false,
        maxLevel: 5
      };
    }

    function unitStatsFor(team, type) {
      const base = unitDefs[type] || unitDefs.infantry;
      const faction = factionUnitStats[team]?.[type] || {};
      return { ...base, ...faction };
    }

    function unitStats(u) {
      return unitStatsFor(u?.team, u?.type);
    }

    function unitName(u) {
      return unitStats(u).name;
    }

    function unitNameFor(team, type) {
      return unitStatsFor(team, type).name;
    }

    function init() {
      state = newState();
      lastMove = null;
      gameState = "playing";
      titleScreenEl.classList.remove("show");
      stopTitleAnimation();
      resultScreenEl.classList.remove("show");
      logLines = ["青軍作戦開始。ヘックスマップで赤軍司令部を占領してください。"];
      selectedFacilityKey = facilityKey(getProductionFacilities("blue")[0]);
      clearSelection();
      render();
    }

    function bootTitle() {
      state = newState();
      lastMove = null;
      gameState = "title";
      logLines = ["タイトル画面を表示中です。"];
      selectedFacilityKey = facilityKey(getProductionFacilities("blue")[0]);
      clearSelection();
      titleScreenEl.classList.add("show");
      resultScreenEl.classList.remove("show");
      animateTitleScreen();
      render();
    }

    function showTitlePanel(kind) {
      const panels = {
        how: `<strong>遊び方</strong><br>歩兵で都市・工場・司令部を占領します。敵部隊を全滅させるか、敵司令部を占領すると勝利です。川と山は通行不可です。橋を使って川を渡り、進軍ルートを確保してください。ユニットは10機編成で、損害を受けると戦闘力が下がります。都市・工場・司令部で残存部隊を補充できます。PCでは右クリック、スマホではキャンセルボタンで選択解除できます。`,
        settings: `<strong>設定</strong><br><label><input type="checkbox" id="settingBattle" checked> 戦闘アニメーションON</label><br><label>戦闘アニメーション速度：<select id="battleSpeedSetting"><option value="slow">遅い</option><option value="normal" selected>普通</option><option value="fast">速い</option></select></label><br><label><input type="checkbox" id="settingSfx"> 効果音 ON</label><br><label>音量 <input type="range" id="settingSfxVolume" min="0" max="100" step="5"></label>`,
        credits: `<strong>クレジット</strong><br>Original browser strategy game prototype`
      };
      titlePanelEl.innerHTML = panels[kind] || "";
      titlePanelEl.classList.toggle("show", !!panels[kind]);
      const speedSelect = document.getElementById("battleSpeedSetting");
      if (speedSelect) {
        speedSelect.value = localStorage.getItem("frontline-hex-battle-speed") || "normal";
        speedSelect.addEventListener("change", () => localStorage.setItem("frontline-hex-battle-speed", speedSelect.value));
      }
      const sfxToggle = document.getElementById("settingSfx");
      const sfxVolume = document.getElementById("settingSfxVolume");
      if (sfxToggle && sfxVolume) {
        sfxToggle.checked = sfxSettings.enabled;
        sfxVolume.value = String(Math.round(sfxSettings.volume * 100));
        sfxToggle.addEventListener("change", () => {
          sfxSettings.enabled = sfxToggle.checked;
          saveSfxSettings();
          if (sfxSettings.enabled) {
            unlockAudio();
            playTurnSound();
          }
        });
        sfxVolume.addEventListener("input", () => {
          sfxSettings.volume = Number(sfxVolume.value) / 100;
          saveSfxSettings();
        });
      }
    }

    function drawTitleScreen(time = 0) {
      if (!titleCanvasEl || !titleCtx) return;
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      const w = titleScreenEl.clientWidth || window.innerWidth;
      const h = titleScreenEl.clientHeight || window.innerHeight;
      const pixelW = Math.round(w * dpr);
      const pixelH = Math.round(h * dpr);
      if (titleCanvasEl.width !== pixelW || titleCanvasEl.height !== pixelH) {
        titleCanvasEl.width = pixelW;
        titleCanvasEl.height = pixelH;
      }
      titleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      titleCtx.clearRect(0, 0, w, h);
      const pulse = Math.sin(time / 900) * .5 + .5;
      const grd = titleCtx.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, "#07111d");
      grd.addColorStop(.52, "#142434");
      grd.addColorStop(1, "#100b12");
      titleCtx.fillStyle = grd;
      titleCtx.fillRect(0, 0, w, h);
      drawTitleHexBackground(titleCtx, w, h, time);
      drawTitleBattlefield(titleCtx, w, h, time);
      drawTitleInfantrySilhouette(titleCtx, w * .08, h * .35, 1, "blue", time);
      drawTitleInfantrySilhouette(titleCtx, w * .92, h * .35, -1, "red", time);
      const titleUnitSize = Math.min(w, h);
      drawTitleTank(titleCtx, w * .13, h * .76, titleUnitSize * .22, "blue", 1, time, pulse);
      drawTitleTank(titleCtx, w * .24, h * .82, titleUnitSize * .18, "blue", 1, time + 180, pulse);
      drawTitleHeavy(titleCtx, w * .35, h * .8, titleUnitSize * .19, "blue", 1, time, pulse);
      drawTitleTank(titleCtx, w * .87, h * .76, titleUnitSize * .23, "red", -1, time, pulse);
      drawTitleTank(titleCtx, w * .76, h * .82, titleUnitSize * .18, "red", -1, time + 180, pulse);
      drawTitleHeavy(titleCtx, w * .65, h * .8, titleUnitSize * .19, "red", -1, time, pulse);
      drawTitleButtons();
    }

    function drawTitleHexBackground(drawCtx, w, h, time) {
      const size = 34;
      const hw = Math.sqrt(3) * size;
      const offset = (time / 80) % (size * 1.5);
      drawCtx.save();
      drawCtx.globalAlpha = .18;
      drawCtx.strokeStyle = "rgba(210,230,250,.42)";
      drawCtx.lineWidth = 1;
      for (let row = -1; row < h / (size * 1.5) + 2; row++) {
        for (let col = -1; col < w / hw + 2; col++) {
          const cx = col * hw + (row % 2) * hw / 2;
          const cy = row * size * 1.5 + offset;
          drawTitleHex(drawCtx, cx, cy, size);
        }
      }
      drawCtx.restore();
    }

    function drawTitleHex(drawCtx, cx, cy, size) {
      drawCtx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = Math.PI / 180 * (60 * i - 30);
        const x = cx + size * Math.cos(angle);
        const y = cy + size * Math.sin(angle);
        if (i === 0) drawCtx.moveTo(x, y);
        else drawCtx.lineTo(x, y);
      }
      drawCtx.closePath();
      drawCtx.stroke();
    }

    function drawTitleBattlefield(drawCtx, w, h, time) {
      const y = h * .77;
      drawCtx.save();
      drawCtx.globalAlpha = .9;
      drawCtx.strokeStyle = "#2f7fc1";
      drawCtx.lineWidth = Math.max(10, h * .018);
      drawCtx.beginPath();
      drawCtx.moveTo(w * .08, y + 16);
      drawCtx.bezierCurveTo(w * .28, y - 28, w * .55, y + 38, w * .92, y - 10);
      drawCtx.stroke();
      drawCtx.strokeStyle = "#b9975d";
      drawCtx.lineWidth = Math.max(12, h * .024);
      drawCtx.beginPath();
      drawCtx.moveTo(w * .43, y + 2);
      drawCtx.lineTo(w * .57, y + 4);
      drawCtx.stroke();
      drawTitleCity(drawCtx, w * .5, y - 42, Math.max(26, h * .045));
      drawCtx.restore();
    }

    function drawTitleCity(drawCtx, x, y, size) {
      drawCtx.save();
      drawCtx.fillStyle = "rgba(160,183,200,.9)";
      for (let i = -2; i <= 2; i++) {
        const bw = size * .28;
        const bh = size * (.55 + ((i + 2) % 3) * .18);
        drawCtx.fillRect(x + i * bw * 1.1, y - bh, bw, bh);
      }
      drawCtx.restore();
    }

    function drawTitleTank(drawCtx, x, y, size, team, dir, time, pulse) {
      drawCtx.save();
      drawCtx.translate(x, y + Math.sin(time / 500) * 2);
      drawCtx.scale(dir, 1);
      drawTankSprite(drawCtx, 0, 0, size, team);
      drawCtx.fillStyle = team === "blue" ? `rgba(115,183,255,${.35 + pulse * .35})` : `rgba(255,138,138,${.35 + pulse * .35})`;
      drawCtx.beginPath();
      drawCtx.arc(size * .32, -size * .18, size * .08, 0, Math.PI * 2);
      drawCtx.fill();
      drawCtx.restore();
    }

    function drawTitleHeavy(drawCtx, x, y, size, team, dir, time, pulse) {
      drawCtx.save();
      drawCtx.translate(x, y + Math.cos(time / 520) * 2);
      drawCtx.scale(dir, 1);
      drawHeavyTankSprite(drawCtx, 0, 0, size, team);
      drawCtx.fillStyle = team === "blue" ? `rgba(115,183,255,${.28 + pulse * .32})` : `rgba(255,138,138,${.28 + pulse * .32})`;
      drawCtx.beginPath();
      drawCtx.arc(size * .36, -size * .2, size * .09, 0, Math.PI * 2);
      drawCtx.fill();
      drawCtx.restore();
    }

    function drawTitleInfantrySilhouette(drawCtx, x, y, dir, team, time) {
      drawCtx.save();
      drawCtx.translate(x, y);
      drawCtx.scale(dir, 1);
      drawCtx.globalAlpha = .38;
      for (let i = 0; i < 5; i++) {
        drawInfantrySprite(drawCtx, i * 24, Math.sin(time / 420 + i) * 4, 34, team);
      }
      drawArtillerySprite(drawCtx, 98, 18, 52, team);
      drawHeavyTankSprite(drawCtx, 155, 28, 62, team);
      drawCtx.restore();
    }

    function drawTitleButtons() {
      return true;
    }

    function animateTitleScreen() {
      if (titleAnimId) return;
      const step = time => {
        if (gameState !== "title") {
          titleAnimId = null;
          return;
        }
        drawTitleScreen(time);
        titleAnimId = requestAnimationFrame(step);
      };
      titleAnimId = requestAnimationFrame(step);
    }

    function stopTitleAnimation() {
      if (titleAnimId) cancelAnimationFrame(titleAnimId);
      titleAnimId = null;
    }

    function render() {
      resizeCanvasToViewport();
      drawBoard();
      renderStats();
      renderInfo();
      renderTerrainInfo();
      renderProduction();
      renderUnitList();
      renderLog();
    }

    function resizeCanvasToViewport() {
      const wrapRect = boardWrapEl.getBoundingClientRect();
      const mobile = window.innerWidth <= 760;
      const availableW = Math.max(300, Math.floor(wrapRect.width - (mobile ? 12 : 24)));
      const remainingH = Math.floor(window.innerHeight - wrapRect.top - (mobile ? 310 : 16));
      const availableH = Math.max(230, Math.min(Math.floor(wrapRect.height - (mobile ? 12 : 24)), remainingH));
      canvasCssWidth = Math.min(availableW, mobile ? availableW : BASE_CANVAS_W);
      canvasCssHeight = Math.min(availableH, mobile ? availableH : BASE_CANVAS_H);

      const sizeKey = `${canvasCssWidth}x${canvasCssHeight}:${mobile}`;
      const oldCenter = screenToWorld(canvasCssWidth / 2, canvasCssHeight / 2);
      const fitW = (canvasCssWidth - 70) / (Math.sqrt(3) * (SIZE - 0.5));
      const fitH = (canvasCssHeight - 58) / (2 + (SIZE - 1) * 1.5);
      BASE_HEX_SIZE = Math.max(mobile ? 16 : 22, Math.min(mobile ? 25 : 28, fitW, fitH));
      BASE_HEX_W = Math.sqrt(3) * BASE_HEX_SIZE;
      BASE_HEX_H = 2 * BASE_HEX_SIZE;
      HEX_SIZE = BASE_HEX_SIZE * zoomScale;
      HEX_W = Math.sqrt(3) * HEX_SIZE;
      HEX_H = 2 * HEX_SIZE;

      if (sizeKey !== lastCanvasSize) {
        const mapW = (BASE_HEX_W * (SIZE - 0.5) + BASE_HEX_SIZE) * zoomScale;
        const mapH = (BASE_HEX_H + (SIZE - 1) * BASE_HEX_SIZE * 1.5) * zoomScale;
        if (!lastCanvasSize) {
          mapOffsetX = (canvasCssWidth - mapW) / 2 + BASE_HEX_SIZE * zoomScale;
          mapOffsetY = (canvasCssHeight - mapH) / 2 + BASE_HEX_SIZE * zoomScale;
        } else {
          mapOffsetX = canvasCssWidth / 2 - oldCenter.x * zoomScale;
          mapOffsetY = canvasCssHeight / 2 - oldCenter.y * zoomScale;
        }
        lastCanvasSize = sizeKey;
      }
      MAP_OFFSET_X = mapOffsetX;
      MAP_OFFSET_Y = mapOffsetY;

      boardEl.style.width = `${canvasCssWidth}px`;
      boardEl.style.height = `${canvasCssHeight}px`;
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      const pixelW = Math.round(canvasCssWidth * dpr);
      const pixelH = Math.round(canvasCssHeight * dpr);
      if (boardEl.width !== pixelW || boardEl.height !== pixelH) {
        boardEl.width = pixelW;
        boardEl.height = pixelH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      clampPan();
    }

    function drawBoard() {
      ctx.clearRect(0, 0, canvasCssWidth, canvasCssHeight);
      ctx.fillStyle = "#091017";
      ctx.fillRect(0, 0, canvasCssWidth, canvasCssHeight);

      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const cell = state.map[y][x];
          const { x: cx, y: cy } = hexToPixel(y, x);
          drawHex(ctx, cx, cy, terrainFill(cell), "#1f2a33", 1.2);
          drawTerrainDetail(cell, cx, cy);
          if (reachable.has(key(x, y))) drawHexOverlay(cx, cy, "rgba(64, 160, 255, .36)", "rgba(120, 200, 255, .9)", 2);
          if (attackable.has(key(x, y))) drawHexOverlay(cx, cy, "rgba(255, 70, 70, .34)", "rgba(255, 120, 120, .95)", 2.4);
          if (selectedId && getSelected()?.x === x && getSelected()?.y === y) drawHexOverlay(cx, cy, "rgba(255, 208, 90, .08)", "#ffd05a", 3.2);
          drawFacility(cell, cx, cy, !!unitAt(x, y));
          if (isProperty(cell)) drawCapture(cell, cx, cy);
        }
      }

      for (const u of state.units) {
        const { x: cx, y: cy } = hexToPixel(u.y, u.x);
        drawUnit(u, cx, cy);
      }
      drawLevelEffects();
    }

    function drawLevelEffects() {
      if (!state.levelEffects) state.levelEffects = [];
      const now = Date.now();
      state.levelEffects = state.levelEffects.filter(effect => effect.until > now);
      for (const effect of state.levelEffects) {
        const { x: cx, y: cy } = hexToPixel(effect.y, effect.x);
        const t = Math.max(0, Math.min(1, (effect.until - now) / effect.duration));
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 1.6);
        ctx.fillStyle = "#ffd05a";
        ctx.strokeStyle = "#111820";
        ctx.lineWidth = 4;
        ctx.font = `900 ${Math.max(14, HEX_SIZE * .38)}px 'Segoe UI', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeText(effect.text, cx, cy - HEX_SIZE * (1.05 + (1 - t) * .5));
        ctx.fillText(effect.text, cx, cy - HEX_SIZE * (1.05 + (1 - t) * .5));
        ctx.restore();
      }
    }

    function hexToPixel(row, col) {
      const p = hexToWorld(row, col);
      return worldToScreen(p.x, p.y);
    }

    function hexToWorld(row, col) {
      return {
        x: col * BASE_HEX_W + (row % 2) * (BASE_HEX_W / 2),
        y: row * (BASE_HEX_SIZE * 1.5)
      };
    }

    function worldToScreen(x, y) {
      return {
        x: mapOffsetX + x * zoomScale,
        y: mapOffsetY + y * zoomScale
      };
    }

    function screenToWorld(x, y) {
      return {
        x: (x - mapOffsetX) / zoomScale,
        y: (y - mapOffsetY) / zoomScale
      };
    }

    function getHexCorners(cx, cy) {
      const points = [];
      for (let i = 0; i < 6; i++) {
        const angle = Math.PI / 180 * (60 * i - 30);
        points.push({
          x: cx + HEX_SIZE * Math.cos(angle),
          y: cy + HEX_SIZE * Math.sin(angle)
        });
      }
      return points;
    }

    function drawHex(drawCtx, cx, cy, fillColor, strokeColor, lineWidth = 1) {
      const corners = getHexCorners(cx, cy);
      drawCtx.beginPath();
      drawCtx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < corners.length; i++) drawCtx.lineTo(corners[i].x, corners[i].y);
      drawCtx.closePath();
      drawCtx.fillStyle = fillColor;
      drawCtx.fill();
      drawCtx.strokeStyle = strokeColor;
      drawCtx.lineWidth = lineWidth;
      drawCtx.stroke();
    }

    function drawHexOverlay(cx, cy, fillColor, strokeColor, lineWidth) {
      drawHex(ctx, cx, cy, fillColor, strokeColor, lineWidth);
    }

    function terrainFill(cell) {
      if (cell.type === "hq") return cell.owner === "red" ? "#a94f55" : "#477caf";
      const colors = {
        plain: "#9bc977",
        forest: "#3f794d",
        mountain: "#85827a",
        city: "#9fb7c8",
        factory: "#64717d",
        river: "#2f7fc1",
        bridge: "#9f8d70"
      };
      return colors[cell.type] || "#9bc977";
    }

    function drawTerrainDetail(cell, cx, cy) {
      ctx.save();
      ctx.globalAlpha = .55;
      ctx.strokeStyle = "rgba(20, 30, 36, .45)";
      ctx.lineWidth = 2;
      if (cell.type === "river") {
        drawWaterConnections(cell, cx, cy);
      } else if (cell.type === "bridge") {
        drawWaterConnections(cell, cx, cy);
        ctx.strokeStyle = "rgba(70,52,34,.85)";
        ctx.lineWidth = Math.max(7, HEX_SIZE * .22);
        ctx.beginPath();
        ctx.moveTo(cx - HEX_SIZE * .65, cy + HEX_SIZE * .05);
        ctx.lineTo(cx + HEX_SIZE * .65, cy - HEX_SIZE * .05);
        ctx.stroke();
        ctx.strokeStyle = "rgba(230,218,190,.85)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = -2; i <= 2; i++) {
          const px = cx + i * HEX_SIZE * .22;
          ctx.moveTo(px - HEX_SIZE * .08, cy - HEX_SIZE * .18);
          ctx.lineTo(px + HEX_SIZE * .08, cy + HEX_SIZE * .18);
        }
        ctx.stroke();
      } else if (cell.type === "forest") {
        ctx.fillStyle = "#2e5738";
        ctx.beginPath(); ctx.arc(cx - 9, cy - 5, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + 8, cy + 4, 6, 0, Math.PI * 2); ctx.fill();
      } else if (cell.type === "mountain") {
        ctx.fillStyle = "rgba(245,245,245,.52)";
        ctx.beginPath();
        ctx.moveTo(cx - 16, cy + 12);
        ctx.lineTo(cx - 4, cy - 12);
        ctx.lineTo(cx + 8, cy + 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(55,55,55,.35)";
        ctx.beginPath();
        ctx.moveTo(cx + 0, cy + 12);
        ctx.lineTo(cx + 12, cy - 8);
        ctx.lineTo(cx + 21, cy + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawWaterConnections(cell, cx, cy) {
      ctx.save();
      ctx.strokeStyle = "rgba(210,235,255,.5)";
      ctx.lineWidth = Math.max(3, HEX_SIZE * .12);
      ctx.lineCap = "round";
      for (const [nx, ny] of hexNeighbors(cell.x, cell.y)) {
        const neighbor = state.map[ny]?.[nx];
        if (!neighbor || (neighbor.type !== "river" && neighbor.type !== "bridge")) continue;
        const next = hexToPixel(ny, nx);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (next.x - cx) * .55, cy + (next.y - cy) * .55);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawFacility(cell, cx, cy, hasUnit) {
      if (!isProperty(cell)) return;
      const icon = terrainDefs[cell.type].icon;
      const uiScale = Math.max(.86, Math.min(1.35, HEX_SIZE / 28));
      const iy = hasUnit ? cy - 13 : cy - 2;
      const ownerColor = cell.owner === "blue" ? "#1f7fff" : cell.owner === "red" ? "#e43b3b" : "#aeb7c2";
      const pendingColor = cell.capturePendingOwner === "blue" || cell.captureInProgressBy === "blue" ? "#73b7ff" : cell.capturePendingOwner === "red" || cell.captureInProgressBy === "red" ? "#ff8a8a" : null;
      ctx.save();
      ctx.fillStyle = cell.owner === "blue" ? "rgba(31,127,255,.92)" : cell.owner === "red" ? "rgba(228,59,59,.92)" : "rgba(170,180,190,.86)";
      ctx.strokeStyle = pendingColor || "#eef6ff";
      ctx.lineWidth = pendingColor ? 4 : 3;
      roundRect(ctx, cx - 17 * uiScale, iy - 13 * uiScale, 34 * uiScale, 25 * uiScale, 7);
      ctx.fill();
      ctx.stroke();
      if (pendingColor) {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = pendingColor;
        ctx.lineWidth = 2;
        roundRect(ctx, cx - 21 * uiScale, iy - 17 * uiScale, 42 * uiScale, 33 * uiScale, 8);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.font = `${17 * uiScale}px 'Segoe UI Symbol', 'Noto Sans JP', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f2f5f7";
      ctx.fillText(icon, cx, iy);
      ctx.fillStyle = ownerColor;
      ctx.beginPath();
      ctx.moveTo(cx - 13 * uiScale, iy + 15 * uiScale);
      ctx.lineTo(cx + 8 * uiScale, iy + 15 * uiScale);
      ctx.lineTo(cx + 8 * uiScale, iy + 21 * uiScale);
      ctx.lineTo(cx - 13 * uiScale, iy + 21 * uiScale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawCapture(cell, cx, cy) {
      if (!isProperty(cell)) return;
      const max = cell.captureDurabilityMax || 10;
      const durability = cell.captureDurability ?? max;
      if (durability >= max && !cell.capturePendingOwner && !cell.captureInProgressBy) return;
      ctx.save();
      ctx.fillStyle = "rgba(8, 12, 16, .82)";
      ctx.strokeStyle = cell.capturePendingOwner === "blue" || cell.captureInProgressBy === "blue" ? "#73b7ff" : cell.capturePendingOwner === "red" || cell.captureInProgressBy === "red" ? "#ff8a8a" : "rgba(255,255,255,.35)";
      ctx.lineWidth = 2;
      roundRect(ctx, cx - 26, cy + HEX_SIZE * .42, 52, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd05a";
      ctx.font = `${Math.max(10, HEX_SIZE * .22)}px 'Segoe UI', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`耐久 ${durability}/${max}`, cx, cy + HEX_SIZE * .42 + 10);
      ctx.restore();
    }

    function drawUnit(u, cx, cy, hexSize = HEX_SIZE) {
      const def = unitStats(u);
      const size = Math.max(22, Math.min(50, hexSize * 1.0));
      const uy = isProperty(state.map[u.y][u.x]) ? cy + hexSize * .28 : cy + hexSize * .04;
      const count = unitCount(u);
      ctx.save();
      if (isDone(u)) ctx.globalAlpha = .58;
      if (state.animatingId === u.id || u.id === selectedId) {
        ctx.beginPath();
        ctx.arc(cx, uy, size * .58, 0, Math.PI * 2);
        ctx.fillStyle = state.animatingId === u.id ? "rgba(255, 208, 90, .42)" : "rgba(255, 208, 90, .2)";
        ctx.fill();
        ctx.strokeStyle = "#ffd05a";
        ctx.lineWidth = Math.max(2, hexSize * .06);
        ctx.stroke();
      }
      drawUnitSprite(ctx, u, cx, uy, size);
      const countFont = Math.max(11, Math.min(18, hexSize * .34));
      ctx.font = `900 ${countFont}px 'Segoe UI', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#05080c";
      ctx.lineWidth = Math.max(3, countFont * .28);
      ctx.strokeText(String(count), cx + size * .36, uy + size * .32);
      ctx.fillStyle = "#fff";
      ctx.fillText(String(count), cx + size * .36, uy + size * .32);
      ctx.fillStyle = "#ffd05a";
      ctx.font = `800 ${Math.max(8, size * .16)}px 'Segoe UI', sans-serif`;
      ctx.fillText(`L${u.level || 1}`, cx - size * .36, uy - size * .32);
      if (isDone(u) || hasMovedOnly(u)) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(8,12,16,.92)";
        ctx.beginPath();
        ctx.arc(cx + size * .33, uy - size * .3, size * .16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = Math.max(2, size * .06);
        if (isDone(u)) {
          ctx.beginPath();
          ctx.moveTo(cx + size * .25, uy - size * .31);
          ctx.lineTo(cx + size * .31, uy - size * .23);
          ctx.lineTo(cx + size * .43, uy - size * .39);
          ctx.stroke();
        } else {
          ctx.font = `900 ${Math.max(9, size * .2)}px 'Segoe UI', sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#fff";
          ctx.fillText("移", cx + size * .33, uy - size * .3);
        }
      }
      ctx.restore();
    }

    function drawUnitSprite(drawCtx, unit, x, y, size) {
      if (unit.type === "infantry") drawInfantrySprite(drawCtx, x, y, size, unit.team);
      else if (unit.type === "tank") drawTankSprite(drawCtx, x, y, size, unit.team);
      else if (unit.type === "heavyTank") drawHeavyTankSprite(drawCtx, x, y, size, unit.team);
      else if (unit.type === "artillery") drawArtillerySprite(drawCtx, x, y, size, unit.team);
      else drawInfantrySprite(drawCtx, x, y, size, unit.team);
    }

    function teamPalette(team) {
      return team === "blue"
        ? { base: "#2d8cff", mid: "#166fc5", dark: "#0a3d72", light: "#cfe8ff", trim: "#061f38", accent: "#77d7ff" }
        : { base: "#f05252", mid: "#bd3333", dark: "#7c1818", light: "#ffe0e0", trim: "#3d0b0b", accent: "#ffb36b" };
    }

    function pixelRect(drawCtx, x, y, w, h, color) {
      drawCtx.fillStyle = color;
      drawCtx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }

    function drawInfantrySprite(drawCtx, x, y, size, team) {
      const p = teamPalette(team);
      const s = size / 34;
      drawCtx.save();
      drawCtx.strokeStyle = "#071019";
      drawCtx.lineWidth = Math.max(2, s * 2.2);
      drawCtx.strokeRect(Math.round(x - 7*s), Math.round(y - 16*s), Math.round(14*s), Math.round(30*s));
      pixelRect(drawCtx, x - 4*s, y - 15*s, 8*s, 8*s, p.light);
      pixelRect(drawCtx, x - 6*s, y - 7*s, 12*s, 13*s, p.base);
      pixelRect(drawCtx, x - 11*s, y - 4*s, 6*s, 5*s, p.dark);
      pixelRect(drawCtx, x + 5*s, y - 2*s, 12*s, 4*s, p.accent);
      pixelRect(drawCtx, x - 5*s, y + 6*s, 4*s, 10*s, p.trim);
      pixelRect(drawCtx, x + 2*s, y + 6*s, 4*s, 10*s, p.trim);
      pixelRect(drawCtx, x - 7*s, y - 17*s, 14*s, 3*s, p.dark);
      drawCtx.restore();
    }

    function drawTankSprite(drawCtx, x, y, size, team) {
      const p = teamPalette(team);
      const s = size / (team === "blue" ? 40 : 43);
      drawCtx.save();
      drawCtx.strokeStyle = "#071019";
      drawCtx.lineWidth = Math.max(2, s * 2.4);
      drawCtx.strokeRect(Math.round(x - 18*s), Math.round(y - 10*s), Math.round(36*s), Math.round(25*s));
      pixelRect(drawCtx, x - 18*s, y + 5*s, 36*s, 9*s, p.trim);
      pixelRect(drawCtx, x - 15*s, y - 2*s, 30*s, 12*s, p.mid);
      if (team === "red") {
        drawCtx.fillStyle = p.dark;
        drawCtx.beginPath();
        drawCtx.ellipse(x, y - 5*s, 10*s, 7*s, 0, 0, Math.PI * 2);
        drawCtx.fill();
        pixelRect(drawCtx, x + 5*s, y - 7*s, 17*s, 4*s, p.accent);
      } else {
        pixelRect(drawCtx, x - 8*s, y - 10*s, 16*s, 10*s, p.dark);
        pixelRect(drawCtx, x + 4*s, y - 8*s, 19*s, 4*s, p.accent);
      }
      pixelRect(drawCtx, x - 13*s, y + 9*s, 5*s, 4*s, "#0b1016");
      pixelRect(drawCtx, x - 3*s, y + 9*s, 5*s, 4*s, "#0b1016");
      pixelRect(drawCtx, x + 8*s, y + 9*s, 5*s, 4*s, "#0b1016");
      pixelRect(drawCtx, x - 12*s, y + 1*s, 24*s, 3*s, p.light);
      drawCtx.restore();
    }

    function drawHeavyTankSprite(drawCtx, x, y, size, team) {
      const p = teamPalette(team);
      const s = size / (team === "blue" ? 42 : 45);
      drawCtx.save();
      drawCtx.strokeStyle = "#071019";
      drawCtx.lineWidth = Math.max(2, s * 2.7);
      drawCtx.strokeRect(Math.round(x - 21*s), Math.round(y - 13*s), Math.round(42*s), Math.round(29*s));
      pixelRect(drawCtx, x - 21*s, y + 5*s, 42*s, 11*s, p.trim);
      pixelRect(drawCtx, x - 18*s, y - 4*s, 36*s, 14*s, p.mid);
      if (team === "red") {
        drawCtx.fillStyle = p.dark;
        drawCtx.beginPath();
        drawCtx.ellipse(x, y - 7*s, 14*s, 9*s, 0, 0, Math.PI * 2);
        drawCtx.fill();
        pixelRect(drawCtx, x + 7*s, y - 10*s, 22*s, 5*s, p.accent);
      } else {
        pixelRect(drawCtx, x - 11*s, y - 14*s, 22*s, 13*s, p.dark);
        pixelRect(drawCtx, x + 7*s, y - 11*s, 25*s, 6*s, p.accent);
      }
      pixelRect(drawCtx, x - 15*s, y + 10*s, 6*s, 5*s, "#0b1016");
      pixelRect(drawCtx, x - 4*s, y + 10*s, 6*s, 5*s, "#0b1016");
      pixelRect(drawCtx, x + 8*s, y + 10*s, 6*s, 5*s, "#0b1016");
      pixelRect(drawCtx, x - 14*s, y + 0*s, 28*s, 4*s, p.light);
      pixelRect(drawCtx, x - 6*s, y - 17*s, 11*s, 4*s, p.light);
      drawCtx.restore();
    }

    function drawArtillerySprite(drawCtx, x, y, size, team) {
      const p = teamPalette(team);
      const s = size / (team === "blue" ? 40 : 43);
      drawCtx.save();
      drawCtx.strokeStyle = "#071019";
      drawCtx.lineWidth = Math.max(2, s * 2.3);
      drawCtx.strokeRect(Math.round(x - 17*s), Math.round(y - 10*s), Math.round(34*s), Math.round(25*s));
      pixelRect(drawCtx, x - 17*s, y + 5*s, 34*s, 9*s, p.trim);
      pixelRect(drawCtx, x - 14*s, y - 1*s, 28*s, 11*s, p.mid);
      pixelRect(drawCtx, x - 8*s, y - 9*s, 15*s, 8*s, p.dark);
      drawCtx.save();
      drawCtx.translate(x + 1*s, y - 9*s);
      drawCtx.rotate(team === "blue" ? -0.42 : -0.28);
      pixelRect(drawCtx, 0, -2*s, (team === "blue" ? 35 : 25)*s, 5*s, p.accent);
      pixelRect(drawCtx, (team === "blue" ? 30 : 21)*s, -3*s, 6*s, 7*s, p.light);
      drawCtx.restore();
      pixelRect(drawCtx, x - 12*s, y + 9*s, 5*s, 4*s, "#0b1016");
      pixelRect(drawCtx, x + 7*s, y + 9*s, 5*s, 4*s, "#0b1016");
      pixelRect(drawCtx, x - 12*s, y + 1*s, 24*s, 3*s, p.light);
      drawCtx.restore();
    }

    function roundRect(drawCtx, x, y, w, h, r) {
      drawCtx.beginPath();
      drawCtx.moveTo(x + r, y);
      drawCtx.lineTo(x + w - r, y);
      drawCtx.quadraticCurveTo(x + w, y, x + w, y + r);
      drawCtx.lineTo(x + w, y + h - r);
      drawCtx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      drawCtx.lineTo(x + r, y + h);
      drawCtx.quadraticCurveTo(x, y + h, x, y + h - r);
      drawCtx.lineTo(x, y + r);
      drawCtx.quadraticCurveTo(x, y, x + r, y);
      drawCtx.closePath();
    }

    function canvasPointToHex(clientX, clientY) {
      const { x: px, y: py } = clientToCanvasPoint(clientX, clientY);
      return getHexAtScreenPoint(px, py);
    }

    function clientToCanvasPoint(clientX, clientY) {
      const rect = boardEl.getBoundingClientRect();
      return {
        x: (clientX - rect.left) * (canvasCssWidth / rect.width),
        y: (clientY - rect.top) * (canvasCssHeight / rect.height)
      };
    }

    function getHexAtScreenPoint(px, py) {
      const point = screenToWorld(px, py);
      let best = null;
      let bestDistance = Infinity;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const center = hexToWorld(y, x);
          const dist = Math.hypot(point.x - center.x, point.y - center.y);
          if (dist < bestDistance) {
            bestDistance = dist;
            best = { x, y };
          }
        }
      }
      return best && bestDistance <= BASE_HEX_SIZE * 1.05 ? best : null;
    }

    function handleCanvasClick(event) {
      const hex = canvasPointToHex(event.clientX, event.clientY);
      if (hex) onCellClick(hex.x, hex.y);
    }

    function handlePointerDown(event) {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      if (!canPanMap() || state.locked) return;
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      boardEl.setPointerCapture?.(event.pointerId);
      if (activePointers.size === 2) {
        const points = [...activePointers.values()];
        pinchState = {
          startDistance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y),
          startZoom: zoomScale,
          moved: false
        };
        pointerState = null;
        return;
      }
      pointerState = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        moved: false
      };
    }

    function handlePointerMove(event) {
      if (activePointers.has(event.pointerId)) activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinchState && activePointers.size >= 2) {
        event.preventDefault();
        const points = [...activePointers.values()].slice(0, 2);
        const distance = Math.max(1, Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y));
        const centerClient = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
        const center = clientToCanvasPoint(centerClient.x, centerClient.y);
        const nextZoom = pinchState.startZoom * (distance / Math.max(1, pinchState.startDistance));
        applyZoomAt(center.x, center.y, nextZoom, true);
        pinchState.moved = true;
        return;
      }
      if (pointerState && pointerState.id === event.pointerId) {
        const dx = event.clientX - pointerState.lastX;
        const dy = event.clientY - pointerState.lastY;
        const total = Math.hypot(event.clientX - pointerState.startX, event.clientY - pointerState.startY);
        if (total > 8) pointerState.moved = true;
        if (pointerState.moved) {
          mapOffsetX += dx;
          mapOffsetY += dy;
          clampPan();
          pointerState.lastX = event.clientX;
          pointerState.lastY = event.clientY;
          render();
          return;
        }
      }
      handleCanvasMove(event);
    }

    function handlePointerUp(event) {
      event.preventDefault();
      activePointers.delete(event.pointerId);
      if (pinchState) {
        if (activePointers.size < 2) pinchState = null;
        pointerState = null;
        boardEl.releasePointerCapture?.(event.pointerId);
        return;
      }
      if (!pointerState || pointerState.id !== event.pointerId) return;
      boardEl.releasePointerCapture?.(event.pointerId);
      const wasDrag = pointerState.moved;
      pointerState = null;
      if (!wasDrag && gameState === "playing" && !state.gameOver && !state.locked) handleCanvasClick(event);
    }

    function clampPan() {
      const mapW = (BASE_HEX_W * (SIZE - 0.5) + BASE_HEX_SIZE) * zoomScale;
      const mapH = (BASE_HEX_H + (SIZE - 1) * BASE_HEX_SIZE * 1.5) * zoomScale;
      const slack = Math.max(70, Math.min(canvasCssWidth, canvasCssHeight) * 0.18);
      mapOffsetX = Math.max(canvasCssWidth - mapW - slack, Math.min(slack, mapOffsetX));
      mapOffsetY = Math.max(canvasCssHeight - mapH - slack, Math.min(slack, mapOffsetY));
      MAP_OFFSET_X = mapOffsetX;
      MAP_OFFSET_Y = mapOffsetY;
    }

    function handleCanvasMove(event) {
      const hex = canvasPointToHex(event.clientX, event.clientY);
      const nextKey = hex ? key(hex.x, hex.y) : "";
      const currentKey = hoveredHex ? key(hoveredHex.x, hoveredHex.y) : "";
      if (nextKey !== currentKey) {
        hoveredHex = hex;
        render();
      }
    }

    function handleCanvasLeave() {
      if (hoveredHex) {
        hoveredHex = null;
        render();
      }
    }

    function terrainClass(cell) {
      if (cell.type === "hq") return cell.owner === "red" ? "hq-red" : "hq-blue";
      return cell.type;
    }

    function renderUnit(u) {
      const def = unitStats(u);
      const el = document.createElement("div");
      el.className = `unit ${u.team} ${def.heavy ? "heavy" : ""} ${isDone(u) ? "done" : ""} ${state.animatingId === u.id ? "animating" : ""}`;
      el.title = `${teamName[u.team]} ${def.name}`;
      el.textContent = def.short;
      const hp = document.createElement("span");
      hp.className = "hp";
      hp.textContent = u.hp;
      el.appendChild(hp);
      return el;
    }

    function renderStats() {
      document.getElementById("turnLabel").textContent = `${teamName[state.active]} ${state.turn}${state.locked ? " 行動中" : ""}`;
      document.getElementById("blueMoney").textContent = state.money.blue;
      document.getElementById("redMoney").textContent = state.money.red;
      const props = state.map.flat().filter(isProperty);
      const blue = props.filter(c => c.owner === "blue").length;
      const red = props.filter(c => c.owner === "red").length;
      document.getElementById("cityCount").textContent = `${blue} / ${red}`;
      const notPlaying = gameState !== "playing";
      document.getElementById("endTurn").disabled = notPlaying || state.locked || state.gameOver || state.active !== "blue";
      document.getElementById("saveGame").disabled = notPlaying || state.locked;
      document.getElementById("loadGame").disabled = state.locked;
      document.getElementById("newGame").disabled = state.locked;
      exitGameBtn.disabled = notPlaying || state.locked || state.gameOver || battleModalEl.classList.contains("show");
      cancelBtn.disabled = notPlaying || state.locked || !selectedId;
      const undoable = canUndoLastMove();
      undoMoveBtn.hidden = !undoable;
      undoMoveBtn.disabled = !undoable;
      zoomInBtn.disabled = state.locked;
      zoomOutBtn.disabled = state.locked;
    }

    function renderInfo() {
      const u = getSelected();
      captureBtn.disabled = gameState !== "playing" || state.locked || !canCapture(u);
      if (!u) {
        infoEl.innerHTML = `<div class="kv"><b>操作</b><span>青軍ユニットを選択してください。</span></div>
          <div class="kv"><b>移動</b><span>緑のヘックスが移動可能範囲です。</span></div>
          <div class="kv"><b>攻撃</b><span>赤く表示された敵ユニットをクリックします。</span></div>
          <div class="kv"><b>施設</b><span>司令部・都市・工場ではターン開始時に残存部隊を補充できます。</span></div>`;
        return;
      }
      const def = unitStats(u);
      const cell = state.map[u.y][u.x];
      const captureText = isProperty(cell)
        ? `耐久 ${cell.captureDurability ?? 10}/${cell.captureDurabilityMax || 10}${cell.captureInProgressBy ? ` / 占領中:${teamName[cell.captureInProgressBy]}` : ""}${cell.capturePendingOwner ? ` / 完了予定:${teamName[cell.capturePendingOwner]}` : ""}`
        : "-";
      infoEl.innerHTML = `
        <div class="kv"><b>部隊</b><span>${teamName[u.team]} ${def.name}</span></div>
        <div class="bars">
          ${meter("残存", unitCount(u), unitMaxCount(u))}
          ${meter("耐久", isProperty(cell) ? (cell.captureDurability ?? 10) : 0, isProperty(cell) ? (cell.captureDurabilityMax || 10) : 10)}
        </div>
        <div class="kv"><b>編成</b><span>${def.name} ${strengthText(u)}</span></div>
        <div class="kv"><b>練度</b><span>Lv ${u.level || 1} / EXP ${u.xp || 0}/100</span></div>
        <div class="kv"><b>性能</b><span>攻撃${effectiveAttack(u)} 防御${effectiveDefense(u)} 移動${def.move} 射程${rangeText(def)}</span></div>
        <div class="kv"><b>状態</b><span>${hasMoved(u) ? "移動済み" : "移動可能"} / ${canEverAttack(u) ? (hasAttacked(u) ? "攻撃済み" : "攻撃可能") : "攻撃不可"} / ${hasCaptured(u) ? "占領済み" : "占領未実行"}</span></div>
        <div class="kv"><b>地形</b><span>${terrainDefs[cell.type].name} 防御+${terrainDefs[cell.type].defense}${terrainDefs[cell.type].infantryOnly ? " / 歩兵のみ" : ""}</span></div>
        <div class="kv"><b>占領</b><span>${captureText}</span></div>`;
    }

    function renderTerrainInfo() {
      if (!hoveredHex) {
        terrainInfoEl.innerHTML = `<div class="kv"><b>地形</b><span>ヘックスにマウスを乗せてください。</span></div>
          <div class="kv"><b>戦闘予測</b><span>攻撃可能な敵にマウスを乗せると予想ダメージを表示します。</span></div>`;
        return;
      }
      const cell = state.map[hoveredHex.y]?.[hoveredHex.x];
      if (!cell) return;
      const terrain = terrainDefs[cell.type];
      const unit = unitAt(hoveredHex.x, hoveredHex.y);
      const selected = getSelected();
      let prediction = "攻撃対象ではありません。";
      if (selected && unit && unit.team !== selected.team && attackable.has(key(unit.x, unit.y)) && canAttack(selected)) {
        const result = predictCombat(selected, unit);
        prediction = `${unitLabel(selected)}の攻撃で${unitLabel(unit)}が約${result.damageCount}機減る見込み。`;
        if (result.counterDamage > 0) prediction += ` 反撃で約${result.counterDamage}機失う可能性。`;
      }
      terrainInfoEl.innerHTML = `
        <div class="kv"><b>座標</b><span>(${hoveredHex.x},${hoveredHex.y})</span></div>
        <div class="kv"><b>地形</b><span>${terrain.name}${isProperty(cell) ? ` / ${teamName[cell.owner]}所有` : ""}</span></div>
        ${isProperty(cell) ? `<div class="kv"><b>施設</b><span>${facilityInfoText(cell)}</span></div>` : ""}
        <div class="kv"><b>防御補正</b><span>+${terrain.defense}</span></div>
        <div class="kv"><b>移動コスト</b><span>${terrainMoveLabel(terrain)}</span></div>
        <div class="kv"><b>部隊</b><span>${unit ? `${teamName[unit.team]} ${unitName(unit)} Lv${unit.level || 1}` : "なし"}</span></div>
        <div class="kv"><b>戦闘予測</b><span>${prediction}</span></div>`;
    }

    function facilityInfoText(cell) {
      const durability = `耐久 ${cell.captureDurability ?? 10}/${cell.captureDurabilityMax || 10}`;
      const labels = [];
      if (cell.type === "factory" || cell.type === "hq") labels.push("生産可能");
      if (cell.type === "hq") labels.push(cell.owner === "red" ? "占領で勝利" : "陥落で敗北");
      return `${teamName[cell.owner]}${terrainDefs[cell.type].name} / ${durability}${labels.length ? " / " + labels.join(" / ") : ""}`;
    }

    function meter(label, value, max) {
      const pct = max > 0 ? Math.max(0, Math.min(100, Math.round(value / max * 100))) : 0;
      return `<div class="meter"><label><span>${label}</span><span>${value}/${max}</span></label><div class="bar"><span style="width:${pct}%"></span></div></div>`;
    }

    function renderProduction() {
      const facilities = getProductionFacilities("blue");
      if (!facilities.length) {
        productionEl.innerHTML = `<div class="kv"><b>施設</b><span>占領中の工場または司令部がありません。</span></div>`;
        return;
      }
      if (!facilities.some(cell => facilityKey(cell) === selectedFacilityKey)) selectedFacilityKey = facilityKey(facilities[0]);
      const selectedFacility = facilities.find(cell => facilityKey(cell) === selectedFacilityKey);
      const queue = state.pendingProductions.filter(item => item.team === "blue");
      const facilityQueue = selectedFacility ? queue.filter(item => item.x === selectedFacility.x && item.y === selectedFacility.y) : [];
      productionEl.innerHTML = `
        <div class="facility-list">
          ${facilities.map(cell => `<button class="facility-btn ${facilityKey(cell) === selectedFacilityKey ? "active" : ""}" data-facility="${facilityKey(cell)}">${terrainDefs[cell.type].name}<br>(${cell.x},${cell.y})</button>`).join("")}
        </div>
        <div class="kv"><b>生産</b><span>${selectedFacility ? `${terrainDefs[selectedFacility.type].name} (${selectedFacility.x},${selectedFacility.y})` : "-"}</span></div>
        <div class="product-grid">
          ${producibleTypes.map(type => {
            const def = unitStatsFor("blue", type);
            const disabled = state.money.blue < def.cost || state.active !== "blue" || state.locked || state.gameOver;
            return `<button class="product-btn" data-produce="${type}" ${disabled ? "disabled" : ""}>${def.name}<br>${def.cost}資金</button>`;
          }).join("")}
        </div>
        <div class="queue">
          <strong>生産予約</strong>
          ${facilityQueue.length ? facilityQueue.map(item => `<div>${unitNameFor(item.team, item.type)}：ターン終了時出撃</div>`).join("") : "<div>この施設の予約なし</div>"}
          ${queue.length !== facilityQueue.length ? `<div class="muted">全施設予約 ${queue.length}件</div>` : ""}
        </div>`;
      for (const btn of productionEl.querySelectorAll(".facility-btn")) {
        btn.addEventListener("click", () => {
          selectedFacilityKey = btn.dataset.facility;
          render();
        });
      }
      for (const btn of productionEl.querySelectorAll(".product-btn")) {
        btn.addEventListener("click", () => produceUnit(btn.dataset.produce));
      }
    }

    function renderUnitList() {
      const units = state.units.filter(u => u.team === "blue").sort((a, b) => a.y - b.y || a.x - b.x);
      unitListEl.innerHTML = units.map(u => {
        const def = unitStats(u);
        const flags = [
          hasMoved(u) ? "移" : "未移",
          canEverAttack(u) ? (hasAttacked(u) ? "攻" : "未攻") : "非攻",
          hasCaptured(u) ? "占" : "",
        ].filter(Boolean).join(" / ");
        return `<div class="unit-row ${u.id === selectedId ? "selected-row" : ""}" data-unit-id="${u.id}">
          <div class="unit-badge">${def.short}</div>
          <div>
            <div class="unit-row-main"><span>${def.name} ${strengthText(u)} Lv${u.level || 1}</span><span>(${u.x},${u.y})</span></div>
            <div class="unit-row-sub">Lv ${u.level || 1} EXP ${u.xp || 0} / 残 ${strengthText(u)} / 攻 ${effectiveAttack(u)} / 防 ${effectiveDefense(u)} / 移 ${def.move} / 射 ${rangeText(def)} / ${flags}</div>
          </div>
        </div>`;
      }).join("");
      for (const row of unitListEl.querySelectorAll(".unit-row")) {
        row.addEventListener("click", () => selectUnit(row.dataset.unitId));
      }
    }

    function renderLog() {
      logEl.innerHTML = `<h2>戦闘ログ</h2>${logLines.slice(0, 18).map(line => `<p>${escapeHtml(line)}</p>`).join("")}`;
    }

    async function onCellClick(x, y) {
      if (gameState !== "playing" || state.gameOver || state.locked || state.active !== "blue") return;
      const clickedUnit = unitAt(x, y);
      const selected = getSelected();

      if (clickedUnit && clickedUnit.team === "blue") {
        selectUnit(clickedUnit.id);
        return;
      }

      const clickedCell = state.map[y][x];
      if (!clickedUnit && isProductionFacility(clickedCell, "blue") && (!selected || !reachable.has(key(x, y)))) {
        selectedFacilityKey = facilityKey(clickedCell);
        clearSelection();
        render();
        return;
      }

      if (!selected) return;

      if (clickedUnit && clickedUnit.team === "red" && attackable.has(key(x, y)) && canAttack(selected)) {
        state.locked = true;
        render();
        await attack(selected, clickedUnit);
        markAttacked(selected);
        state.locked = false;
        checkVictory();
        if (state.units.includes(selected)) selectUnit(selected.id);
        else render();
        return;
      }

      const pathInfo = reachable.get(key(x, y));
      if (!clickedUnit && pathInfo && canMove(selected)) {
        const fromX = selected.x;
        const fromY = selected.y;
        selected.x = x;
        selected.y = y;
        markMoved(selected);
        lastMove = { unitId: selected.id, fromX, fromY, toX: x, toY: y, turn: state.turn, team: state.active, cancelable: true };
        playMoveSound(selected);
        addLog(`${unitLabel(selected)}が移動。`);
        checkVictory();
        selectUnit(selected.id);
      }
    }

    function selectUnit(id) {
      const u = state.units.find(unit => unit.id === id);
      if (!u || u.team !== state.active || state.locked) return;
      selectedId = id;
      if (isDone(u)) {
        reachable = new Map();
        attackable = new Set();
        addLog("このユニットは行動済みです。");
      } else {
        reachable = canMove(u) ? getReachable(u) : new Map();
        attackable = canAttack(u) ? getAttackableCells(u) : new Set();
      }
      render();
    }

    function clearSelection() {
      selectedId = null;
      reachable = new Map();
      attackable = new Set();
    }

    function cancelSelection() {
      if (gameState !== "playing" || state.locked) return;
      clearSelection();
      addLog("選択をキャンセルしました。");
      render();
    }

    function canUndoLastMove() {
      if (!lastMove?.cancelable || gameState !== "playing" || state.locked || state.gameOver || state.active !== "blue") return false;
      if (lastMove.turn !== state.turn || lastMove.team !== state.active || selectedId !== lastMove.unitId) return false;
      const u = state.units.find(unit => unit.id === lastMove.unitId);
      if (!u || u.x !== lastMove.toX || u.y !== lastMove.toY || hasAttacked(u) || hasCaptured(u)) return false;
      return !unitAt(lastMove.fromX, lastMove.fromY);
    }

    function undoLastMove() {
      if (!canUndoLastMove()) return false;
      const u = state.units.find(unit => unit.id === lastMove.unitId);
      u.x = lastMove.fromX;
      u.y = lastMove.fromY;
      u.hasMoved = false;
      u.moved = false;
      u.hasActed = false;
      lastMove = null;
      addLog(`${unitLabel(u)}の移動を取り消しました。`);
      selectUnit(u.id);
      return true;
    }

    function getSelected() {
      return state.units.find(u => u.id === selectedId);
    }

    function hexNeighbors(x, y) {
      const dirsEven = [[1,0],[-1,0],[0,-1],[-1,-1],[0,1],[-1,1]];
      const dirsOdd = [[1,0],[-1,0],[1,-1],[0,-1],[1,1],[0,1]];
      const dirs = y % 2 ? dirsOdd : dirsEven;
      return dirs.map(([dx, dy]) => [x + dx, y + dy]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE);
    }

    function getReachable(u) {
      const def = unitStats(u);
      const maxCost = def.move;
      const start = key(u.x, u.y);
      const costs = new Map([[start, { cost: 0, path: [] }]]);
      const queue = [{ x: u.x, y: u.y, cost: 0, path: [] }];
      while (queue.length) {
        queue.sort((a, b) => a.cost - b.cost);
        const cur = queue.shift();
        for (const [nx, ny] of hexNeighbors(cur.x, cur.y)) {
          const occupant = unitAt(nx, ny);
          if (occupant) continue;
          if (!canEnterTerrain(u, nx, ny)) continue;
          const step = terrainDefs[state.map[ny][nx].type].move;
          const nextCost = cur.cost + step;
          const k = key(nx, ny);
          if (nextCost <= maxCost && (!costs.has(k) || nextCost < costs.get(k).cost)) {
            const path = [...cur.path, { x: nx, y: ny }];
            costs.set(k, { cost: nextCost, path });
            queue.push({ x: nx, y: ny, cost: nextCost, path });
          }
        }
      }
      costs.delete(start);
      return costs;
    }

    function canEnterTerrain(u, x, y) {
      return isPassableTerrain(u, state.map[y][x].type);
    }

    function isPassableTerrain(u, terrainType) {
      const terrain = terrainDefs[terrainType];
      if (!terrain || terrain.passable === false || !Number.isFinite(terrain.move)) return false;
      return true;
    }

    function terrainMoveLabel(terrain) {
      return terrain.passable === false || !Number.isFinite(terrain.move) ? "移動不可" : terrain.move;
    }

    function getAttackableCells(u) {
      const set = new Set();
      const def = unitStats(u);
      for (const enemy of state.units.filter(other => other.team !== u.team)) {
        const d = hexDistance(u.x, u.y, enemy.x, enemy.y);
        if (d <= def.range && d >= (def.minRange || 1) && hasLineOfSight(u, enemy)) set.add(key(enemy.x, enemy.y));
      }
      return set;
    }

    function hasLineOfSight(attacker, defender) {
      return !!attacker && !!defender;
    }

    function offsetToCube(x, y) {
      const q = x - (y - (y & 1)) / 2;
      const r = y;
      return { q, r, s: -q - r };
    }

    function hexDistance(ax, ay, bx, by) {
      const a = offsetToCube(ax, ay);
      const b = offsetToCube(bx, by);
      return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.s - b.s));
    }

    function unitMaxCount(u) {
      return Math.max(1, u?.maxCount || MAX_UNIT_COUNT);
    }

    function unitCount(u) {
      return Math.max(0, Math.min(unitMaxCount(u), u?.count ?? unitMaxCount(u)));
    }

    function setUnitCount(u, count) {
      u.maxCount = unitMaxCount(u);
      u.count = Math.max(0, Math.min(u.maxCount, count));
      const def = unitStats(u);
      if (def) u.hp = Math.max(0, Math.min(def.hp, Math.round(def.hp * (u.count / u.maxCount))));
    }

    function strengthText(u) {
      return `${unitCount(u)}/${unitMaxCount(u)}`;
    }

    function rangeText(def) {
      return def.minRange && def.minRange > 1 ? `${def.minRange}-${def.range}` : String(def.range);
    }

    function unitAffinity(attacker, defender) {
      if (attacker.type === "infantry" && (defender.type === "tank" || defender.type === "heavyTank")) return .65;
      if ((attacker.type === "tank" || attacker.type === "heavyTank") && defender.type === "infantry") return 1.2;
      if (attacker.type === "heavyTank" && defender.type === "tank") return 1.25;
      if (attacker.type === "artillery" && defender.type !== "infantry") return 1.12;
      return 1;
    }

    async function attack(attacker, defender) {
      const result = predictCombat(attacker, defender);
      await showBattleScene(attacker, defender, result);
      applyBattleResult(attacker, defender, result);
    }

    function applyBattleResult(attacker, defender, result) {
      if (!state.units.includes(attacker)) return;
      if (state.units.includes(defender)) {
        setUnitCount(defender, result.defenderAfter);
      }
      gainExperience(attacker, result.attackDamage * 10);
      addLog(`${unitLabel(attacker)}が${unitLabel(defender)}を攻撃。${unitLabel(defender)} ${result.defenderBefore}→${result.defenderAfter}`);
      if (result.defenderAfter <= 0) {
        addLog(`${unitLabel(defender)}部隊を撃破。`);
        gainExperience(attacker, 30);
        state.units = state.units.filter(u => u.id !== defender.id);
      } else if (result.countered && result.counterDamage > 0 && state.units.includes(defender)) {
        setUnitCount(attacker, result.attackerAfter);
        gainExperience(defender, result.counterDamage * 10);
        addLog(`${unitLabel(defender)}が反撃。${unitLabel(attacker)} ${result.attackerBefore}→${result.attackerAfter}`);
        if (result.attackerAfter <= 0) {
          addLog(`${unitLabel(attacker)}部隊を撃破。`);
          state.units = state.units.filter(u => u.id !== attacker.id);
          selectedId = null;
        }
      }
    }

    function showBattleScene(attacker, defender, result) {
      const attackerDef = unitStats(attacker);
      const defenderDef = unitStats(defender);
      const defenderTerrain = terrainDefs[state.map[defender.y]?.[defender.x]?.type] || terrainDefs.plain;
      const attackerTerrain = terrainDefs[state.map[attacker.y]?.[attacker.x]?.type] || terrainDefs.plain;
      const destroyed = result.defenderAfter <= 0;
      const counterText = result.counterDamage > 0
        ? `<br>${escapeHtml(unitLabel(defender))}の反撃。${escapeHtml(unitLabel(attacker))} ${result.attackerBefore}→${result.attackerAfter}。`
        : "";
      battleContentEl.innerHTML = `
        <div class="battle-field">
          <div class="battle-sides">
            <div class="battle-card ${attacker.team} advance" style="--advance:${attacker.team === "blue" ? "9px" : "-9px"}">
              <div class="battle-name">${escapeHtml(teamName[attacker.team])} ${escapeHtml(attackerDef.name)}</div>
              <div class="battle-count" data-count-label="attacker">残存 ${result.attackerBefore}/${unitMaxCount(attacker)}</div>
              ${strengthIcons(result.attackerBefore, unitMaxCount(attacker), "attacker", attacker)}
              <div>攻撃 ${effectiveAttack(attacker)} / 防御 ${effectiveDefense(attacker)}</div>
              <div>地形 ${escapeHtml(attackerTerrain.name)} 防御+${attackerTerrain.defense}</div>
            </div>
            <div class="battle-vs">VS</div>
            <div class="battle-card ${defender.team} shake ${destroyed ? "dimmed" : ""}">
              <div class="battle-name">${escapeHtml(teamName[defender.team])} ${escapeHtml(defenderDef.name)}</div>
              <div class="battle-count" data-count-label="defender">残存 ${result.defenderBefore}/${unitMaxCount(defender)}</div>
              ${strengthIcons(result.defenderBefore, unitMaxCount(defender), "defender", defender)}
              <div>攻撃 ${effectiveAttack(defender)} / 防御 ${effectiveDefense(defender)}</div>
              <div>地形 ${escapeHtml(defenderTerrain.name)} 防御+${defenderTerrain.defense}</div>
            </div>
          </div>
          <div class="battle-fx-layer">
            <span class="battle-callout">FIRE!</span>
            <span class="battle-callout hit">HIT!</span>
            ${destroyed ? `<span class="battle-callout destroyed">撃破！</span>` : ""}
            ${battleProjectiles(attacker, result.attackerBefore, false)}
            ${battleImpacts(attacker, result.attackDamage, false)}
            ${result.countered && result.counterDamage > 0 ? `
              ${battleProjectiles(defender, result.defenderAfter, true)}
              ${battleImpacts(defender, result.counterDamage, true)}` : ""}
          </div>
        </div>
        <div class="battle-result">
          ${escapeHtml(attackerDef.name)}の攻撃。${escapeHtml(unitLabel(defender))} ${result.defenderBefore}→${result.defenderAfter}。<br>
          損害 ${result.attackDamage}機。${counterText}
        </div>`;
      battleModalEl.classList.add("show");
      setTimeout(() => playFireSound(attacker), battleSkipEl.checked ? 40 : 500);
      setTimeout(playExplosionSound, battleSkipEl.checked ? 100 : 1350);
      if (result.countered && result.counterDamage > 0) setTimeout(() => playFireSound(defender), battleSkipEl.checked ? 180 : 2200);
      const speed = getBattleSpeedConfig();
      const duration = battleSkipEl.checked ? 650 : speed.duration + speed.hold;
      const timers = [];
      return new Promise(resolve => {
        timers.push(...animateStrengthChange("defender", result.defenderBefore, result.defenderAfter, unitMaxCount(defender), battleSkipEl.checked ? 120 : speed.hitDelay, speed.step));
        if (result.countered) {
          timers.push(...animateStrengthChange("attacker", result.attackerBefore, result.attackerAfter, unitMaxCount(attacker), battleSkipEl.checked ? 180 : speed.counterDelay, speed.step));
        }
        const close = () => {
          for (const id of timers) clearTimeout(id);
          clearTimeout(timer);
          battleModalEl.classList.remove("show");
          battleCloseResolver = null;
          resolve();
        };
        battleCloseResolver = close;
        const timer = setTimeout(close, duration);
      });
    }

    function battleProjectiles(unit, count, reverse) {
      const shots = Math.max(1, Math.min(unit.type === "infantry" ? 8 : 6, Math.ceil(count / (unit.type === "infantry" ? 1.4 : 2))));
      let html = "";
      for (let i = 0; i < shots; i++) {
        const top = 82 + (i % 2) * 18;
        const delay = (reverse ? 2.15 : .52) + i * .12;
        html += `<span class="battle-projectile ${unit.type} ${reverse ? "counter" : ""}" style="--top:${top}px;--delay:${delay}s"></span>`;
      }
      return html;
    }

    function battleImpacts(unit, damage, reverse) {
      const booms = Math.max(1, Math.min(unit.type === "infantry" ? 3 : 5, damage || 1));
      let html = "";
      for (let i = 0; i < booms; i++) {
        const top = 72 + (i % 2) * 20;
        const delay = (reverse ? 2.95 : 1.34) + i * .16;
        html += `<span class="battle-impact ${unit.type} ${reverse ? "counter" : ""}" style="--top:${top}px;--delay:${delay}s"></span>`;
      }
      return html;
    }

    function animateStrengthChange(role, from, to, max, delay, stepMs) {
      const timers = [];
      const diff = Math.abs(from - to);
      if (!diff) {
        timers.push(setTimeout(() => updateBattleStrengthDisplay(role, to, max), delay));
        return timers;
      }
      for (let i = 1; i <= diff; i++) {
        const next = from + Math.sign(to - from) * i;
        timers.push(setTimeout(() => updateBattleStrengthDisplay(role, next, max), delay + (i - 1) * stepMs));
      }
      return timers;
    }

    function getBattleSpeedConfig() {
      const speed = localStorage.getItem("frontline-hex-battle-speed") || "normal";
      if (speed === "slow") return { duration: 4200, hitDelay: 1900, counterDelay: 3400, step: 360, hold: 2500 };
      if (speed === "fast") return { duration: 3000, hitDelay: 1050, counterDelay: 1800, step: 120, hold: 800 };
      return { duration: 2800, hitDelay: 1450, counterDelay: 2600, step: 220, hold: 1500 };
    }

    function strengthIcons(count, max = MAX_UNIT_COUNT, role = "", unit = null) {
      let html = `<div class="strength-icons" data-strength="${role}" aria-label="${count}/${max}">`;
      const type = unit?.type || "tank";
      const team = unit?.team || "";
      for (let i = 1; i <= max; i++) html += `<span class="mini-${type} ${team} ${i > count ? "lost" : ""}"></span>`;
      return `${html}</div>`;
    }

    function updateBattleStrengthDisplay(role, count, max) {
      const el = battleContentEl.querySelector(`[data-strength="${role}"]`);
      if (!el) return;
      el.setAttribute("aria-label", `${count}/${max}`);
      [...el.children].forEach((child, index) => child.classList.toggle("lost", index + 1 > count));
      const label = battleContentEl.querySelector(`[data-count-label="${role}"]`);
      if (label) label.textContent = `残存 ${count}/${max}`;
    }

    function drawBattleUnitGroup(drawCtx, unit, x, y, count, maxCount, side) {
      const gap = 14;
      for (let i = 0; i < maxCount; i++) {
        const px = x + (i % 5) * gap * (side === "left" ? 1 : -1);
        const py = y + Math.floor(i / 5) * 14;
        drawCtx.globalAlpha = i < count ? 1 : .25;
        drawMiniUnit(drawCtx, unit.type, px, py, 12, unit.team);
      }
      drawCtx.globalAlpha = 1;
    }

    function drawMiniUnit(drawCtx, type, x, y, size, team) {
      if (type === "infantry") drawMiniInfantry(drawCtx, x, y, size, team);
      else if (type === "tank") drawMiniTank(drawCtx, x, y, size, team);
      else if (type === "heavyTank") drawMiniHeavyTank(drawCtx, x, y, size, team);
      else drawMiniArtillery(drawCtx, x, y, size, team);
    }

    function drawMiniInfantry(drawCtx, x, y, size, team) { drawInfantrySprite(drawCtx, x, y, size * 1.8, team); }
    function drawMiniTank(drawCtx, x, y, size, team) { drawTankSprite(drawCtx, x, y, size * 2, team); }
    function drawMiniHeavyTank(drawCtx, x, y, size, team) { drawHeavyTankSprite(drawCtx, x, y, size * 2, team); }
    function drawMiniArtillery(drawCtx, x, y, size, team) { drawArtillerySprite(drawCtx, x, y, size * 2, team); }

    function predictCombat(attacker, defender) {
      const aDef = unitStats(attacker);
      const dDef = unitStats(defender);
      const terrainBonus = terrainDefs[state.map[defender.y][defender.x].type].defense;
      const attackerBefore = unitCount(attacker);
      const defenderBefore = unitCount(defender);
      const baseDamage = effectiveAttack(attacker) * unitAffinity(attacker, defender);
      const defenseValue = effectiveDefense(defender) + terrainBonus;
      const variance = 0.82 + Math.random() * 0.36;
      const rawDamage = (baseDamage - defenseValue * 0.5) * variance;
      const pressure = rawDamage / 15;
      const damageCount = Math.max(rawDamage < 2 ? 0 : 1, Math.round(pressure));
      const damage = Math.min(defenderBefore, Math.max(0, Math.min(5, damageCount)));
      const defenderAfter = Math.max(0, defenderBefore - damage);
      let counterDamage = 0;
      const countered = defenderAfter > 0 && canCounterAttack(defender, attacker);
      if (countered) {
        const attackerTerrain = terrainDefs[state.map[attacker.y][attacker.x].type].defense;
        const counterBase = (effectiveAttack(defender) * unitAffinity(defender, attacker)) - (effectiveDefense(attacker) + attackerTerrain) * 0.55;
        const counterRaw = counterBase * (0.78 + Math.random() * 0.28) * 0.78;
        counterDamage = Math.min(attackerBefore, Math.max(counterRaw < 3 ? 0 : 1, Math.min(4, Math.round(counterRaw / 18))));
      }
      return {
        attackerBefore,
        attackerAfter: Math.max(0, attackerBefore - counterDamage),
        defenderBefore,
        defenderAfter,
        attackDamage: damage,
        damageCount: damage,
        counterDamage,
        destroyed: defenderAfter <= 0,
        countered
      };
    }

    function canCounterAttack(defender, attacker) {
      if (!defender || !canEverAttack(defender)) return false;
      const def = unitStats(defender);
      const distance = hexDistance(attacker.x, attacker.y, defender.x, defender.y);
      if (distance < (def.minRange || 1) || distance > def.range || !hasLineOfSight(defender, attacker)) return false;
      const attackerDef = unitStats(attacker);
      if (attackerDef.minRange && distance > 1) return false;
      return true;
    }

    function effectiveAttack(u) {
      const def = unitStats(u);
      const levelBonus = 1 + Math.max(0, (u.level || 1) - 1) * .05;
      return Math.round(def.attack * levelBonus * (unitCount(u) / unitMaxCount(u)));
    }

    function effectiveDefense(u) {
      const levelBonus = 1 + Math.max(0, (u.level || 1) - 1) * .05;
      return Math.round(unitStats(u).defense * levelBonus);
    }

    function gainExperience(u, amount) {
      if (!u || !state.units.includes(u)) return;
      if (u.exp === undefined) u.exp = u.xp || 0;
      if (u.maxLevel === undefined) u.maxLevel = 5;
      u.exp += amount;
      u.xp = u.exp;
      let leveled = false;
      while ((u.level || 1) < u.maxLevel && u.exp >= 100 * (u.level || 1)) {
        u.exp -= 100 * (u.level || 1);
        u.xp = u.exp;
        u.level = (u.level || 1) + 1;
        leveled = true;
        addLog(`${unitLabel(u)}がレベル${u.level}になった。`);
      }
      if (leveled) {
        if (!state.levelEffects) state.levelEffects = [];
        state.levelEffects.push({ x: u.x, y: u.y, text: "LEVEL UP!", until: Date.now() + 1800, duration: 1800 });
        playLevelUpSound();
        showToast(`${unitName(u)} Lv${u.level}になった！`);
      }
    }

    function doCapture() {
      const u = getSelected();
      if (!canCapture(u)) return;
      captureUnit(u);
      checkVictory();
      selectUnit(u.id);
    }

    function captureUnit(u) {
      const cell = state.map[u.y][u.x];
      if (!isProperty(cell) || cell.owner === u.team) return;
      if (cell.captureInProgressBy && cell.captureInProgressBy !== u.team) {
        cell.captureDurability = cell.captureDurabilityMax || 10;
      }
      cell.captureInProgressBy = u.team;
      cell.captureTeam = u.team;
      const before = cell.captureDurability ?? 10;
      cell.captureDurability = Math.max(0, before - unitCount(u));
      markCaptured(u);
      addLog(`${unitLabel(u)}が${terrainDefs[cell.type].name}を占領中。耐久度 ${before}→${cell.captureDurability}`);
      if (cell.captureDurability <= 0) {
        cell.capturePendingOwner = u.team;
        playCaptureSound();
        gainExperience(u, 20);
        addLog(`${unitLabel(u)}が占領経験を得た。`);
        addLog(`${teamName[u.team]}が${terrainDefs[cell.type].name}を占領完了予定。`);
      }
    }

    function facilityRecoverUnit(u) {
      const cell = state.map[u.y][u.x];
      const terrain = terrainDefs[cell.type];
      if (!isProperty(cell) || cell.owner !== u.team || !terrain.repair) return;
      const old = { count: unitCount(u) };
      const reinforce = cell.type === "city" ? 1 : 2;
      setUnitCount(u, unitCount(u) + reinforce);
      if (unitCount(u) !== old.count) {
        addLog(`${unitLabel(u)}が${terrain.name}で補充。${old.count}→${unitCount(u)}`);
      }
    }

    async function endTurn() {
      if (state.gameOver || state.locked || state.active !== "blue") return;
      state.locked = true;
      lastMove = null;
      deployPendingProductions("blue");
      checkVictory();
      if (state.gameOver) return;
      clearSelection();
      collectIncome("blue");
      startTurn("red");
      addLog("青軍ターン終了。赤軍が行動します。");
      render();
      await showTurnMessage("赤軍ターン開始", 950);
      turnMessageEl.textContent = "敵部隊が行動中";
      turnMessageEl.classList.add("show");
      await sleep(280);
      turnMessageEl.classList.remove("show");
      await cpuTurn();
    }

    async function cpuTurn() {
      if (state.gameOver) return;
      const reds = state.units.filter(u => u.team === "red").sort((a, b) => a.y - b.y || a.x - b.x);
      for (const u of reds) {
        if (!state.units.includes(u) || state.gameOver) continue;
        await centerCameraOnUnit(u, 430);
        await sleep(180);
        const objective = chooseCpuObjective(u);
        if (objective && canMove(u)) {
          const move = bestCpuMove(u, objective);
          if (move) await animateCpuMove(u, move);
        }
        if (canCapture(u)) {
          state.animatingId = u.id;
          captureUnit(u);
          render();
          await sleep(280);
        }
        const enemy = bestAttackTarget(u);
        if (enemy && canAttack(u)) {
          await centerCameraBetweenHexes(u.y, u.x, enemy.y, enemy.x, 400);
          state.animatingId = u.id;
          addLog(`${unitLabel(u)}が攻撃準備。`);
          render();
          await sleep(300);
          await attack(u, enemy);
          markAttacked(u);
          render();
          await sleep(360);
        }
        checkVictory();
      }
      state.animatingId = null;
      if (!state.gameOver) {
        collectIncome("red");
        cpuProduce();
        deployPendingProductions("red");
        checkVictory();
        if (state.gameOver) return;
        state.turn += 1;
        await showTurnMessage("敵ターン終了", 850);
        startTurn("blue");
        addLog(`青軍ターン ${state.turn} 開始。`);
        await showTurnMessage("青軍ターン開始", 1050);
      }
      state.locked = false;
      clearSelection();
      render();
    }

    async function animateCpuMove(u, move) {
      state.animatingId = u.id;
      addLog(`${unitLabel(u)}が移動開始。`);
      playMoveSound(u);
      for (const step of move.path) {
        if (!state.units.includes(u)) break;
        u.x = step.x;
        u.y = step.y;
        const world = hexToWorld(u.y, u.x);
        mapOffsetX += (canvasCssWidth / 2 - (mapOffsetX + world.x * zoomScale)) * .38;
        mapOffsetY += (canvasCssHeight / 2 - (mapOffsetY + world.y * zoomScale)) * .38;
        clampPan();
        render();
        await sleep(210);
      }
      markMoved(u);
      addLog(`${unitLabel(u)}が移動。`);
      render();
      await sleep(180);
    }

    function startTurn(team) {
      applyPendingCaptures();
      checkVictory();
      if (state.gameOver) return;
      state.active = team;
      for (const u of state.units.filter(unit => unit.team === team)) {
        u.moved = false;
        u.attacked = false;
        u.captured = false;
        u.hasMoved = false;
        u.hasAttacked = false;
        u.hasCaptured = false;
        u.hasActed = false;
        facilityRecoverUnit(u);
      }
    }

    function applyPendingCaptures() {
      for (const cell of state.map.flat()) {
        if (!isProperty(cell) || !cell.capturePendingOwner) continue;
        cell.owner = cell.capturePendingOwner;
        addLog(`${teamName[cell.owner]}が${terrainDefs[cell.type].name}を占領した。`);
        cell.capturePendingOwner = null;
        cell.captureInProgressBy = null;
        cell.captureTeam = null;
        cell.capture = 0;
        cell.captureDurabilityMax = cell.captureDurabilityMax || 10;
        cell.captureDurability = cell.captureDurabilityMax;
      }
    }

    function bestCpuMove(u, target) {
      const moves = [...getReachable(u).entries()].map(([k, info]) => {
        const [x, y] = k.split(",").map(Number);
        return { x, y, cost: info.cost, path: info.path, d: hexDistance(x, y, target.x, target.y) };
      });
      if (u.type === "artillery" && target.team && target.team !== u.team) {
        moves.sort((a, b) => Math.abs(3 - a.d) - Math.abs(3 - b.d) || a.cost - b.cost);
      } else {
        moves.sort((a, b) => a.d - b.d || b.cost - a.cost);
      }
      return moves[0];
    }

    function chooseCpuObjective(u) {
      const def = unitStats(u);
      if (unitCount(u) <= Math.ceil(unitMaxCount(u) * 0.45)) {
        const safe = nearestFriendlyProperty(u);
        if (safe) return safe;
      }
      if (u.type === "infantry") {
        const targetProperty = nearestCapturableProperty(u);
        if (targetProperty) return targetProperty;
      }
      return bestEnemyForRole(u) || nearestEnemy(u);
    }

    function nearestFriendlyProperty(u) {
      return state.map.flat()
        .filter(cell => isProperty(cell) && cell.owner === u.team)
        .sort((a, b) => hexDistance(u.x, u.y, a.x, a.y) - hexDistance(u.x, u.y, b.x, b.y))[0];
    }

    function nearestCapturableProperty(u) {
      return state.map.flat()
        .filter(cell => isProperty(cell) && cell.owner !== u.team)
        .sort((a, b) => {
          const aScore = (a.type === "hq" ? -8 : a.type === "factory" ? -4 : 0) + hexDistance(u.x, u.y, a.x, a.y);
          const bScore = (b.type === "hq" ? -8 : b.type === "factory" ? -4 : 0) + hexDistance(u.x, u.y, b.x, b.y);
          return aScore - bScore;
        })[0];
    }

    function bestEnemyForRole(u) {
      const enemies = state.units.filter(other => other.team !== u.team);
      const priority = { heavyTank: 0, tank: 1, artillery: 2, infantry: 3 };
      if (u.type === "tank" || u.type === "heavyTank") {
        return enemies.sort((a, b) => (priority[a.type] ?? 9) - (priority[b.type] ?? 9) || hexDistance(u.x, u.y, a.x, a.y) - hexDistance(u.x, u.y, b.x, b.y))[0];
      }
      if (u.type === "artillery") {
        return enemies.sort((a, b) => hexDistance(u.x, u.y, b.x, b.y) - hexDistance(u.x, u.y, a.x, a.y))[0];
      }
      return enemies.sort((a, b) => hexDistance(u.x, u.y, a.x, a.y) - hexDistance(u.x, u.y, b.x, b.y))[0];
    }

    function bestAttackTarget(u) {
      const targets = state.units.filter(other => other.team !== u.team).filter(other => {
        const def = unitStats(u);
        const d = hexDistance(u.x, u.y, other.x, other.y);
        return d <= def.range && d >= (def.minRange || 1) && hasLineOfSight(u, other);
      });
      if (u.type === "tank" || u.type === "heavyTank") {
        const priority = { heavyTank: 0, tank: 1, artillery: 2, infantry: 3 };
        return targets.sort((a, b) => (priority[a.type] ?? 9) - (priority[b.type] ?? 9) || unitCount(a) - unitCount(b))[0];
      }
      return targets.sort((a, b) => unitCount(a) - unitCount(b))[0];
    }

    function nearestEnemy(u) {
      return state.units.filter(other => other.team !== u.team).sort((a, b) => hexDistance(u.x, u.y, a.x, a.y) - hexDistance(u.x, u.y, b.x, b.y))[0];
    }

    function nearestEnemyInRange(u) {
      const def = unitStats(u);
      return state.units.filter(other => other.team !== u.team).filter(other => {
        const d = hexDistance(u.x, u.y, other.x, other.y);
        return d <= def.range && d >= (def.minRange || 1) && hasLineOfSight(u, other);
      }).sort((a, b) => unitCount(a) - unitCount(b) || hexDistance(u.x, u.y, a.x, a.y) - hexDistance(u.x, u.y, b.x, b.y))[0];
    }

    function produceUnit(type) {
      if (state.active !== "blue" || state.locked || state.gameOver) return;
      const def = unitStatsFor("blue", type);
      const facility = getProductionFacilities("blue").find(cell => facilityKey(cell) === selectedFacilityKey);
      if (!def || !facility) {
        showToast("生産施設を選択してください。");
        return;
      }
      if (state.money.blue < def.cost) {
        showToast("資金が不足しています。");
        return;
      }
      state.money.blue -= def.cost;
      state.pendingProductions.push({ team: "blue", type, x: facility.x, y: facility.y, facilityType: facility.type });
      addLog(`${def.name}を生産予約しました。ターン終了時に配置されます。`);
      render();
    }

    function cpuProduce() {
      const facilities = getProductionFacilities("red");
      if (!facilities.length || state.gameOver) return;
      const choices = state.money.red >= unitStatsFor("red", "heavyTank").cost ? ["heavyTank", "tank", "infantry", "artillery"] : ["tank", "infantry", "artillery"];
      const type = choices.find(candidate => state.money.red >= unitStatsFor("red", candidate).cost);
      if (!type) return;
      const facility = facilities[0];
      state.money.red -= unitStatsFor("red", type).cost;
      state.pendingProductions.push({ team: "red", type, x: facility.x, y: facility.y, facilityType: facility.type });
      addLog(`赤軍が${unitNameFor("red", type)}を生産予約。ターン終了時に配置されます。`);
    }

    function deployPendingProductions(team) {
      if (!state.pendingProductions) state.pendingProductions = [];
      const remaining = [];
      for (const item of state.pendingProductions) {
        if (item.team !== team) {
          remaining.push(item);
          continue;
        }
        const facility = state.map[item.y]?.[item.x];
        if (!facility || !isProductionFacility(facility, team)) {
          addLog(`${unitNameFor(team, item.type)}は生産施設を失ったため出撃できませんでした。`);
          continue;
        }
        const spot = findDeploymentSpot(facility.x, facility.y, item.type);
        if (!spot) {
          remaining.push(item);
          addLog(`${terrainDefs[facility.type].name}周辺に配置場所がありません。${unitNameFor(team, item.type)}は次ターンへ持ち越します。`);
          continue;
        }
        const deployed = unit(team, item.type, spot.x, spot.y);
        markMoved(deployed);
        markAttacked(deployed);
        state.units.push(deployed);
        addLog(`${unitNameFor(team, item.type)}が${terrainDefs[facility.type].name}から出撃しました。`);
      }
      state.pendingProductions = remaining;
    }

    function findDeploymentSpot(x, y, type) {
      const proto = { type };
      const spots = hexNeighbors(x, y).map(([nx, ny]) => ({ x: nx, y: ny })).filter(spot => !unitAt(spot.x, spot.y) && canEnterTerrain(proto, spot.x, spot.y));
      spots.sort((a, b) => terrainDefs[state.map[a.y][a.x].type].move - terrainDefs[state.map[b.y][b.x].type].move);
      return spots[0];
    }

    function canMove(u) {
      return !!u && !hasMoved(u);
    }

    function canAttack(u) {
      return !!u && canEverAttack(u) && !hasAttacked(u) && !hasCaptured(u);
    }

    function canEverAttack(u) {
      if (!u) return false;
      const def = unitStats(u);
      return def.attack > 0 && def.range > 0;
    }

    function canStandOnCapturable(u) {
      if (!u || u.type !== "infantry") return false;
      const cell = state.map[u.y][u.x];
      return isProperty(cell) && cell.owner !== u.team;
    }

    function canCapture(u) {
      return !!u && u.team === state.active && canStandOnCapturable(u) && !hasCaptured(u) && !hasAttacked(u);
    }

    function isDone(u) {
      return !!u && (hasAttacked(u) || hasCaptured(u));
    }

    function hasMoved(u) {
      return !!u && !!(u.hasMoved || u.moved);
    }

    function hasAttacked(u) {
      return !!u && !!(u.hasAttacked || u.attacked);
    }

    function hasCaptured(u) {
      return !!u && !!(u.hasCaptured || u.captured);
    }

    function hasMovedOnly(u) {
      return hasMoved(u) && !isDone(u);
    }

    function markMoved(u) {
      u.hasMoved = true;
      u.moved = true;
      u.hasActed = isDone(u);
    }

    function markAttacked(u) {
      if (lastMove?.unitId === u.id) lastMove.cancelable = false;
      u.hasAttacked = true;
      u.attacked = true;
      u.hasActed = true;
    }

    function markCaptured(u) {
      if (lastMove?.unitId === u.id) lastMove.cancelable = false;
      u.hasCaptured = true;
      u.captured = true;
      u.hasActed = true;
    }

    function collectIncome(team) {
      const owned = state.map.flat().filter(c => isProperty(c) && c.owner === team).length;
      const income = owned * 50;
      state.money[team] += income;
      addLog(`${teamName[team]}は施設収入 ${income} を獲得。`);
    }

    function checkVictory() {
      const blueUnits = state.units.filter(u => u.team === "blue");
      const redUnits = state.units.filter(u => u.team === "red");
      const redHq = state.map[14][14];
      const blueHq = state.map[0][0];
      if (redUnits.length === 0) finish("victory", "敵部隊を全滅させました。");
      else if (redHq.owner === "blue") finish("victory", "敵司令部を占領しました。");
      else if (blueUnits.length === 0) finish("defeat", "自軍部隊が全滅しました。");
      else if (blueHq.owner === "red") finish("defeat", "自軍司令部を占領されました。");
    }

    function finish(result, reason) {
      if (state.gameOver) return;
      state.gameOver = true;
      gameState = result;
      state.locked = false;
      const victory = result === "victory";
      if (victory) playVictorySound();
      else playDefeatSound();
      addLog(`${victory ? "勝利" : "敗北"}。${reason}`);
      resultTitleEl.textContent = victory ? "勝利！ MISSION COMPLETE" : "敗北… MISSION FAILED";
      resultTitleEl.classList.toggle("defeat", !victory);
      resultReasonEl.textContent = reason;
      resultScreenEl.classList.add("show");
      clearSelection();
      render();
    }

    function saveGame() {
      state.sfxSettings = { ...sfxSettings };
      localStorage.setItem(SAVE_KEY, JSON.stringify({ state, logLines }));
      showToast("セーブしました。");
    }

    function openExitDialog() {
      if (gameState !== "playing" || state.locked || state.gameOver || battleModalEl.classList.contains("show")) return;
      exitDialogEl.classList.add("show");
      exitDialogEl.setAttribute("aria-hidden", "false");
    }

    function closeExitDialog() {
      exitDialogEl.classList.remove("show");
      exitDialogEl.setAttribute("aria-hidden", "true");
    }

    function exitToTitle(shouldSave) {
      if (shouldSave) saveGame();
      closeExitDialog();
      bootTitle();
    }

    function loadGame() {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        showToast("セーブデータがありません。");
        return;
      }
      try {
        const data = JSON.parse(raw);
        state = data.state;
        migrateState(state);
        lastMove = null;
        gameState = "playing";
        titleScreenEl.classList.remove("show");
        stopTitleAnimation();
        resultScreenEl.classList.remove("show");
        logLines = data.logLines || ["ロードしました。"];
        selectedFacilityKey = facilityKey(getProductionFacilities("blue")[0]);
        clearSelection();
        render();
        showToast("ロードしました。");
      } catch {
        showToast("ロードに失敗しました。");
      }
    }

    function migrateState(saved) {
      if (saved.sfxSettings) {
        sfxSettings = { enabled: saved.sfxSettings.enabled !== false, volume: Math.max(0, Math.min(1, saved.sfxSettings.volume ?? .45)) };
        saveSfxSettings();
      } else {
        saved.sfxSettings = { ...sfxSettings };
      }
      if (!saved.pendingProductions) saved.pendingProductions = saved.productionQueue || [];
      saved.pendingProductions = saved.pendingProductions
        .map(item => ({
          team: item.team,
          type: item.type || item.unitType,
          x: item.x ?? item.facilityCol,
          y: item.y ?? item.facilityRow,
          facilityType: item.facilityType || saved.map?.[item.y ?? item.facilityRow]?.[item.x ?? item.facilityCol]?.type || "factory"
        }))
        .filter(item => unitDefs[item.type] && (item.team === "blue" || item.team === "red") && Number.isInteger(item.x) && Number.isInteger(item.y));
      delete saved.productionQueue;
      saved.units = (saved.units || []).filter(u => unitDefs[u.type]);
      saved.locked = false;
      saved.animatingId = null;
      if (!saved.levelEffects) saved.levelEffects = [];
      const template = makeMap();
      const oldPathPrefix = String.fromCharCode(114, 111, 97, 100);
      const stalePathKeys = [oldPathPrefix + "Connection", oldPathPrefix + "Major", oldPathPrefix + "Network", oldPathPrefix + "Path"];
      for (const row of saved.map) {
        for (const cell of row) {
          if (cell.captureTeam === undefined) cell.captureTeam = null;
          if (cell.captureDurabilityMax === undefined) cell.captureDurabilityMax = 10;
          if (cell.captureDurability === undefined) cell.captureDurability = cell.captureDurabilityMax;
          if (cell.capturePendingOwner === undefined) cell.capturePendingOwner = null;
          if (cell.captureInProgressBy === undefined) cell.captureInProgressBy = null;
          const next = template[cell.y]?.[cell.x];
          if (next) {
            const savedOwner = isProperty(cell) ? cell.owner : next.owner;
            const savedDurability = isProperty(cell) && isProperty(next) ? cell.captureDurability : next.captureDurability;
            cell.type = next.type;
            cell.owner = isProperty(next) ? savedOwner : "neutral";
            cell.captureDurability = isProperty(next) ? savedDurability : next.captureDurability;
            cell.captureDurabilityMax = next.captureDurabilityMax;
          } else {
            if (!terrainDefs[cell.type]) cell.type = "plain";
          }
          for (const prop of stalePathKeys) delete cell[prop];
        }
      }
      for (const u of saved.units) {
        const def = unitStats(u);
        delete u.fuel;
        delete u.ammo;
        if (u.level === undefined) u.level = 1;
        if (u.exp === undefined) u.exp = u.xp || 0;
        if (u.xp === undefined) u.xp = u.exp || 0;
        if (u.maxLevel === undefined) u.maxLevel = 5;
        if (u.hasMoved === undefined) u.hasMoved = !!u.moved;
        if (u.hasAttacked === undefined) u.hasAttacked = !!u.attacked;
        if (u.hasCaptured === undefined) u.hasCaptured = !!u.captured;
        u.moved = !!u.hasMoved;
        u.attacked = !!u.hasAttacked;
        u.captured = !!u.hasCaptured;
        u.hasActed = isDone(u);
        if (u.supplied === undefined) u.supplied = false;
        if (u.maxCount === undefined) u.maxCount = MAX_UNIT_COUNT;
        if (u.count === undefined) u.count = MAX_UNIT_COUNT;
        u.maxCount = MAX_UNIT_COUNT;
        setUnitCount(u, u.count);
        u.hp = Math.min(u.hp, unitStats(u).hp);
      }
      for (const u of saved.units) {
        if (!canEnterTerrain(u, u.x, u.y)) {
          const spot = nearestOpenPassable(u);
          if (spot) {
            u.x = spot.x;
            u.y = spot.y;
          }
        }
      }
    }

    function nearestOpenPassable(u) {
      const candidates = [];
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          if (unitAt(x, y) && unitAt(x, y).id !== u.id) continue;
          if (!canEnterTerrain(u, x, y)) continue;
          candidates.push({ x, y, d: hexDistance(u.x, u.y, x, y) });
        }
      }
      return candidates.sort((a, b) => a.d - b.d)[0];
    }

    function getProductionFacilities(team) {
      return state.map.flat().filter(cell => isProductionFacility(cell, team));
    }

    function isProductionFacility(cell, team) {
      return !!cell && (cell.type === "factory" || cell.type === "hq") && cell.owner === team;
    }

    function isProperty(cell) {
      return !!cell && (cell.type === "city" || cell.type === "factory" || cell.type === "hq");
    }

    function facilityKey(cell) {
      return cell ? `${cell.x},${cell.y}` : "";
    }

    function unitAt(x, y) {
      return state.units.find(u => u.x === x && u.y === y);
    }

    function key(x, y) {
      return `${x},${y}`;
    }

    function unitLabel(u) {
      return `${teamName[u.team]}${unitName(u)}`;
    }

    function addLog(line) {
      logLines.unshift(line);
    }

    function sleep(ms) {
      return new Promise(resolve => setTimeout(resolve, ms));
    }

    function escapeHtml(text) {
      return String(text).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[ch]));
    }

    function showToast(message) {
      toastEl.textContent = message;
      toastEl.classList.add("show");
      clearTimeout(showToast.timer);
      showToast.timer = setTimeout(() => toastEl.classList.remove("show"), 2200);
    }

    function loadSfxSettings() {
      try {
        const saved = JSON.parse(localStorage.getItem("frontline-hex-sfx") || "null");
        return { enabled: saved?.enabled !== false, volume: Math.max(0, Math.min(1, saved?.volume ?? .45)) };
      } catch {
        return { enabled: true, volume: .45 };
      }
    }

    function saveSfxSettings() {
      try {
        localStorage.setItem("frontline-hex-sfx", JSON.stringify(sfxSettings));
      } catch {}
    }

    function unlockAudio() {
      if (!sfxSettings.enabled) return null;
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        if (!audioContext) audioContext = new AudioCtor();
        if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
        return audioContext;
      } catch {
        return null;
      }
    }

    function playTone(frequency, duration, type = "sine", gain = .12, endFrequency = frequency) {
      const ac = unlockAudio();
      if (!ac || !sfxSettings.enabled) return;
      try {
        const osc = ac.createOscillator();
        const amp = ac.createGain();
        const now = ac.currentTime;
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
        amp.gain.setValueAtTime(Math.max(.0001, gain * sfxSettings.volume), now);
        amp.gain.exponentialRampToValueAtTime(.0001, now + duration);
        osc.connect(amp).connect(ac.destination);
        osc.start(now);
        osc.stop(now + duration + .02);
      } catch {}
    }

    function playNoise(duration = .25, gain = .1) {
      const ac = unlockAudio();
      if (!ac || !sfxSettings.enabled) return;
      try {
        const length = Math.max(1, Math.floor(ac.sampleRate * duration));
        const buffer = ac.createBuffer(1, length, ac.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
        const source = ac.createBufferSource();
        const amp = ac.createGain();
        source.buffer = buffer;
        amp.gain.value = gain * sfxSettings.volume;
        source.connect(amp).connect(ac.destination);
        source.start();
      } catch {}
    }

    function playMoveSound(u) {
      if (u?.type === "infantry") {
        playTone(150, .06, "square", .045, 110);
        setTimeout(() => playTone(135, .06, "square", .04, 100), 95);
      } else {
        playTone(u?.type === "heavyTank" ? 58 : 72, .32, "sawtooth", .075, 48);
      }
    }

    function playFireSound(u) {
      if (u?.type === "infantry") {
        playNoise(.1, .07);
        playTone(520, .08, "square", .045, 220);
      } else {
        const heavy = u?.type === "heavyTank" || u?.type === "artillery";
        playTone(heavy ? 68 : 92, heavy ? .38 : .25, "sawtooth", heavy ? .18 : .13, 34);
        playNoise(heavy ? .32 : .2, heavy ? .14 : .09);
      }
    }

    function playExplosionSound() {
      playTone(72, .45, "sine", .16, 28);
      playNoise(.42, .16);
    }

    function playCaptureSound() {
      playTone(330, .16, "square", .08, 440);
      setTimeout(() => playTone(520, .22, "square", .08, 660), 130);
    }

    function playLevelUpSound() {
      [440, 554, 659, 880].forEach((frequency, index) => setTimeout(() => playTone(frequency, .18, "triangle", .07), index * 105));
    }

    function playVictorySound() {
      [392, 523, 659, 784].forEach((frequency, index) => setTimeout(() => playTone(frequency, .3, "triangle", .1), index * 150));
    }

    function playDefeatSound() {
      [220, 174, 131].forEach((frequency, index) => setTimeout(() => playTone(frequency, .42, "sawtooth", .08, frequency * .7), index * 180));
    }

    function playTurnSound() {
      playTone(392, .14, "triangle", .055, 494);
      setTimeout(() => playTone(587, .18, "triangle", .05), 120);
    }

    async function showTurnMessage(text, durationMs = 1100) {
      turnMessageEl.textContent = text;
      turnMessageEl.classList.add("show");
      playTurnSound();
      await sleep(durationMs);
      turnMessageEl.classList.remove("show");
      await sleep(180);
    }

    function centerCameraOnHex(row, col, durationMs = 420) {
      const world = hexToWorld(row, col);
      return animateCameraToWorld(world.x, world.y, durationMs);
    }

    function centerCameraOnUnit(u, durationMs = 420) {
      return u ? centerCameraOnHex(u.y, u.x, durationMs) : Promise.resolve();
    }

    function centerCameraBetweenHexes(row1, col1, row2, col2, durationMs = 420) {
      const a = hexToWorld(row1, col1);
      const b = hexToWorld(row2, col2);
      return animateCameraToWorld((a.x + b.x) / 2, (a.y + b.y) / 2, durationMs);
    }

    function animateCameraToWorld(worldX, worldY, durationMs) {
      if (battleModalEl.classList.contains("show")) return Promise.resolve();
      const startX = mapOffsetX;
      const startY = mapOffsetY;
      const targetX = canvasCssWidth / 2 - worldX * zoomScale;
      const targetY = canvasCssHeight / 2 - worldY * zoomScale;
      const started = performance.now();
      return new Promise(resolve => {
        const step = now => {
          const p = Math.min(1, (now - started) / Math.max(1, durationMs));
          const eased = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          mapOffsetX = startX + (targetX - startX) * eased;
          mapOffsetY = startY + (targetY - startY) * eased;
          clampPan();
          render();
          if (p < 1) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
    }

    function zoomMap(delta) {
      applyZoomAt(canvasCssWidth / 2, canvasCssHeight / 2, zoomScale + delta, window.innerWidth <= 760);
    }

    function applyZoomAt(screenX, screenY, nextZoom, touchMode = false) {
      const min = touchMode ? MIN_ZOOM_TOUCH : MIN_ZOOM_PC;
      const max = touchMode ? MAX_ZOOM_TOUCH : MAX_ZOOM_PC;
      const clamped = Math.max(min, Math.min(max, nextZoom));
      if (Math.abs(clamped - zoomScale) < 0.001) return;
      const before = screenToWorld(screenX, screenY);
      zoomScale = clamped;
      HEX_SIZE = BASE_HEX_SIZE * zoomScale;
      HEX_W = Math.sqrt(3) * HEX_SIZE;
      HEX_H = 2 * HEX_SIZE;
      mapOffsetX = screenX - before.x * zoomScale;
      mapOffsetY = screenY - before.y * zoomScale;
      clampPan();
      render();
    }

    function handleWheel(event) {
      if (!canPanMap() || state.locked) return;
      event.preventDefault();
      const point = clientToCanvasPoint(event.clientX, event.clientY);
      const direction = event.deltaY < 0 ? 1 : -1;
      const factor = direction > 0 ? 1.12 : 1 / 1.12;
      applyZoomAt(point.x, point.y, zoomScale * factor, false);
    }

    function canPanMap() {
      return gameState === "playing" || gameState === "watch";
    }

    document.getElementById("endTurn").addEventListener("click", endTurn);
    document.getElementById("saveGame").addEventListener("click", saveGame);
    document.getElementById("loadGame").addEventListener("click", loadGame);
    document.getElementById("newGame").addEventListener("click", () => {
      init();
      showToast("新規ゲームを開始しました。");
    });
    document.getElementById("titleNew").addEventListener("click", init);
    document.getElementById("titleLoad").addEventListener("click", loadGame);
    document.getElementById("titleHow").addEventListener("click", () => showTitlePanel("how"));
    document.getElementById("titleSettings").addEventListener("click", () => showTitlePanel("settings"));
    document.getElementById("titleCredits").addEventListener("click", () => showTitlePanel("credits"));
    document.getElementById("resultTitleBtn").addEventListener("click", bootTitle);
    document.getElementById("resultRetryBtn").addEventListener("click", init);
    document.getElementById("resultWatchBtn").addEventListener("click", () => {
      resultScreenEl.classList.remove("show");
      gameState = "watch";
      state.gameOver = true;
      render();
    });
    exitGameBtn.addEventListener("click", openExitDialog);
    document.getElementById("exitSave").addEventListener("click", () => exitToTitle(true));
    document.getElementById("exitDiscard").addEventListener("click", () => exitToTitle(false));
    document.getElementById("exitCancel").addEventListener("click", closeExitDialog);
    boardEl.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    boardEl.addEventListener("pointermove", handlePointerMove);
    boardEl.addEventListener("pointerup", handlePointerUp);
    boardEl.addEventListener("pointercancel", event => {
      activePointers.delete(event.pointerId);
      pointerState = null;
      pinchState = null;
    });
    boardEl.addEventListener("wheel", handleWheel, { passive: false });
    boardEl.addEventListener("contextmenu", event => {
      event.preventDefault();
      if (!undoLastMove()) cancelSelection();
    });
    boardEl.addEventListener("mouseleave", handleCanvasLeave);
    zoomInBtn.addEventListener("click", () => zoomMap(0.12));
    zoomOutBtn.addEventListener("click", () => zoomMap(-0.12));
    battleCloseBtn.addEventListener("click", () => {
      if (battleCloseResolver) battleCloseResolver();
    });
    window.addEventListener("resize", () => {
      clampPan();
      render();
    });
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./service-worker.js", { scope: "./" }).catch(() => {});
      });
    }
    captureBtn.addEventListener("click", doCapture);
    undoMoveBtn.addEventListener("click", undoLastMove);
    cancelBtn.addEventListener("click", cancelSelection);

    bootTitle();
