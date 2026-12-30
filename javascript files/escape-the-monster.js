const directions = [
    { dx: 0, dy: -1, key: 'ArrowUp', wasd: 'w' },
    { dx: 1, dy: 0, key: 'ArrowRight', wasd: 'd' },
    { dx: 0, dy: 1, key: 'ArrowDown', wasd: 's' },
    { dx: -1, dy: 0, key: 'ArrowLeft', wasd: 'a' }
];
const invalidStep = -1;

function neighbors(index, width, height) {
    const x = index % width;
    const y = Math.floor(index / width);
    return directions
        .map(({ dx, dy }) => ({ x: x + dx, y: y + dy }))
        .filter(({ x: nextX, y: nextY }) => nextX >= 0 && nextX < width && nextY >= 0 && nextY < height)
        .map(({ x: nextX, y: nextY }) => nextY * width + nextX);
}

function randomInteger(maximum) {
    return Math.floor(Math.random() * maximum);
}

function shortestSteps(grid, start) {
    const steps = new Int16Array(grid.open.length);
    steps.fill(invalidStep);
    const queue = new Int32Array(grid.open.length);
    let head = 0;
    let tail = 0;
    steps[start] = 0;
    queue[tail++] = start;

    while (head < tail) {
        const current = queue[head++];
        for (const next of neighbors(current, grid.width, grid.height)) {
            if (!grid.open[next] || steps[next] !== invalidStep) continue;
            steps[next] = steps[current] + 1;
            queue[tail++] = next;
        }
    }
    return steps;
}

function monsterRoutes(grid) {
    return grid.open.map((isOpen, target) => {
        const nextStep = new Int16Array(grid.open.length);
        nextStep.fill(invalidStep);
        if (!isOpen) return nextStep;

        const queue = new Int32Array(grid.open.length);
        let head = 0;
        let tail = 0;
        nextStep[target] = target;
        queue[tail++] = target;
        while (head < tail) {
            const current = queue[head++];
            for (const next of neighbors(current, grid.width, grid.height)) {
                if (!grid.open[next] || nextStep[next] !== invalidStep) continue;
                nextStep[next] = current;
                queue[tail++] = next;
            }
        }
        return nextStep;
    });
}

function hasEscapeRoute(grid, playerStart, exit, monsterStart, routes) {
    const cellCount = grid.open.length;
    const visited = new Uint8Array(cellCount * cellCount);
    const queue = new Int32Array(cellCount * cellCount);
    let head = 0;
    let tail = 0;
    const firstState = playerStart * cellCount + monsterStart;
    visited[firstState] = 1;
    queue[tail++] = firstState;

    while (head < tail) {
        const state = queue[head++];
        const player = Math.floor(state / cellCount);
        const monster = state % cellCount;
        for (const nextPlayer of neighbors(player, grid.width, grid.height)) {
            if (!grid.open[nextPlayer] || nextPlayer === monster) continue;
            if (nextPlayer === exit) return true;

            let nextMonster = monster;
            let caught = false;
            for (let step = 0; step < 2; step += 1) {
                const chasedStep = routes[nextPlayer][nextMonster];
                if (chasedStep === invalidStep || chasedStep === nextPlayer) {
                    caught = chasedStep === nextPlayer;
                    break;
                }
                nextMonster = chasedStep;
            }
            if (caught) continue;

            const nextState = nextPlayer * cellCount + nextMonster;
            if (!visited[nextState]) {
                visited[nextState] = 1;
                queue[tail++] = nextState;
            }
        }
    }
    return false;
}

function findEscapePath(grid, playerStart, exit, monsterStart, routes) {
    const cellCount = grid.open.length;
    const stateCount = cellCount * cellCount;
    const visited = new Uint8Array(stateCount);
    const parents = new Int32Array(stateCount);
    const playerMoves = new Int32Array(stateCount);
    const queue = new Int32Array(stateCount);
    parents.fill(invalidStep);
    playerMoves.fill(invalidStep);
    let head = 0;
    let tail = 0;
    let winningState = invalidStep;
    const firstState = playerStart * cellCount + monsterStart;
    visited[firstState] = 1;
    queue[tail++] = firstState;

    while (head < tail && winningState === invalidStep) {
        const state = queue[head++];
        const player = Math.floor(state / cellCount);
        const monster = state % cellCount;
        for (const nextPlayer of neighbors(player, grid.width, grid.height)) {
            if (!grid.open[nextPlayer] || nextPlayer === monster) continue;
            if (nextPlayer === exit) {
                winningState = state;
                break;
            }

            let nextMonster = monster;
            let caught = false;
            for (let step = 0; step < 2; step += 1) {
                const chasedStep = routes[nextPlayer][nextMonster];
                if (chasedStep === invalidStep || chasedStep === nextPlayer) {
                    caught = chasedStep === nextPlayer;
                    break;
                }
                nextMonster = chasedStep;
            }
            if (caught) continue;

            const nextState = nextPlayer * cellCount + nextMonster;
            if (visited[nextState]) continue;
            visited[nextState] = 1;
            parents[nextState] = state;
            playerMoves[nextState] = nextPlayer;
            queue[tail++] = nextState;
        }
    }
    if (winningState === invalidStep) return null;

    const path = [exit];
    while (winningState !== firstState) {
        path.push(playerMoves[winningState]);
        winningState = parents[winningState];
    }
    return path.reverse();
}

function makeEscapeMap(level) {
    const sizeIncrease = Math.min(4, Math.floor((level - 1) / 2));
    const width = 9 + sizeIncrease * 2;
    const height = 7 + sizeIncrease * 2;
    const cellCount = width * height;
    const pathLength = Math.min(14, 8 + Math.floor((level - 1) / 3));
    const minimumEscapeDistance = Math.min(10, 6 + Math.floor((level - 1) / 3));
    const wallChance = Math.min(0.3, 0.18 + (level - 1) * 0.009);

    for (let attempt = 0; attempt < 200; attempt += 1) {
        const requiredEscapeDistance = Math.max(5, minimumEscapeDistance - Math.floor(attempt / 50));
        const route = [];
        const start = randomInteger(cellCount);
        route.push(start);

        while (route.length < pathLength) {
            const options = neighbors(route[route.length - 1], width, height)
                .filter((index) => !route.includes(index));
            if (options.length === 0) break;
            route.push(options[randomInteger(options.length)]);
        }
        if (route.length !== pathLength) continue;

        const routeCells = new Set(route);
        const open = Array.from({ length: cellCount }, (_, index) => (
            routeCells.has(index) || Math.random() >= wallChance
        ));
        const grid = { width, height, open };
        const distances = shortestSteps(grid, start);
        if (distances[route[route.length - 1]] < requiredEscapeDistance) continue;
        const monsterChoices = [];
        let farthestDistance = invalidStep;
        for (let index = 0; index < cellCount; index += 1) {
            if (!open[index] || routeCells.has(index) || distances[index] === invalidStep) continue;
            if (distances[index] > farthestDistance) farthestDistance = distances[index];
            monsterChoices.push(index);
        }
        if (monsterChoices.length === 0) continue;

        const farChoices = monsterChoices.filter((index) => distances[index] >= Math.max(4, farthestDistance - 2));
        const routes = monsterRoutes(grid);
        for (let choice = farChoices.length - 1; choice > 0; choice -= 1) {
            const swap = randomInteger(choice + 1);
            [farChoices[choice], farChoices[swap]] = [farChoices[swap], farChoices[choice]];
        }
        for (const monster of farChoices) {
            if (hasEscapeRoute(grid, start, route[route.length - 1], monster, routes)) {
                return { ...grid, player: start, exit: route[route.length - 1], monster, routes };
            }
        }
    }
    throw new Error('Unable to generate a solvable maze after 200 attempts.');
}

const boardElement = document.getElementById('game-board');
const statusElement = document.getElementById('game-status');
const levelElement = document.getElementById('level-number');
const streakElement = document.getElementById('win-streak');
const retryButton = document.getElementById('retry-game');
const fullscreenButton = document.getElementById('fullscreen-game');
const soundButton = document.getElementById('sound-toggle');
const audioStatusElement = document.getElementById('audio-status');
const gameElement = document.getElementById('escape-game');
let currentMap;
let wins = 0;
let active = true;
let lastResult = '';
let soundEnabled = true;
let audioContext;
let proximityTimer;
let proximityTimeout;
let proximityMode = '';
let proximityInterval = 0;
let boardRevision = 0;
let monsterMoveTimer;
let roundTransitionTimer;
let solutionTimer;
let solutionCells = [];
let boardCells = [];
let pointerStart;
let exitHoldTimer;
let exitHoldTriggered = false;
let suppressNextClick = false;
let suppressClickTimer;

function showStatus(message) {
    statusElement.textContent = message;
}

function updateSoundButton() {
    soundButton.textContent = `Sound: ${soundEnabled ? 'on' : 'off'}`;
    soundButton.setAttribute('aria-pressed', String(soundEnabled));
}

function startAudio() {
    if (!soundEnabled) return false;
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
        audioStatusElement.textContent = 'Sound is unavailable in this browser.';
        return false;
    }

    try {
        audioContext ||= new AudioContextConstructor();
        if (audioContext.state === 'suspended') {
            audioContext.resume().catch((error) => {
                audioStatusElement.textContent = `Sound could not start: ${error.message}`;
            });
        }
        return true;
    } catch (error) {
        audioStatusElement.textContent = `Sound could not start: ${error.message}`;
        return false;
    }
}

function playSweep(startFrequency, endFrequency, duration, waveform, volume, delay = 0) {
    if (!soundEnabled || !audioContext) return;
    const startTime = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(startFrequency, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration);
}

function playMovementSound() {
    playSweep(300, 155, 0.11, 'triangle', 0.035);
}

function playHeartbeat() {
    playSweep(105, 76, 0.13, 'sine', 0.075);
    playSweep(88, 64, 0.12, 'sine', 0.065, 0.17);
}

function playStrollingSound() {
    playSweep(145, 82, 0.1, 'triangle', 0.035);
    playSweep(125, 72, 0.1, 'triangle', 0.03, 0.28);
}

function stopProximitySound() {
    clearInterval(proximityTimer);
    clearTimeout(proximityTimeout);
    proximityTimer = undefined;
    proximityTimeout = undefined;
    proximityMode = '';
    proximityInterval = 0;
}

function isAdjacent(first, second, width) {
    const firstX = first % width;
    const firstY = Math.floor(first / width);
    const secondX = second % width;
    const secondY = Math.floor(second / width);
    return Math.abs(firstX - secondX) + Math.abs(firstY - secondY) === 1;
}

function updateProximitySound(delay = 0) {
    if (!soundEnabled || !audioContext || !currentMap) return;
    const distance = shortestSteps(currentMap, currentMap.player)[currentMap.monster];
    const mode = distance >= 5 ? 'stroll' : distance <= 1 ? 'very fast heartbeat' : 'heartbeat';
    const interval = distance >= 5 ? 1400 : distance === 4 ? 1050 : distance === 3 ? 760 : distance === 2 ? 540 : 360;
    if (mode === proximityMode && interval === proximityInterval) return;

    stopProximitySound();
    proximityMode = mode;
    proximityInterval = interval;
    audioStatusElement.textContent = mode === 'stroll'
        ? 'Sound on: soft footsteps; the monster is 5 or more tiles away.'
        : `Sound on: ${mode}; the monster is ${distance} ${distance === 1 ? 'tile' : 'tiles'} away.`;
    const playCue = () => {
        if (mode === 'stroll') playStrollingSound();
        else playHeartbeat();
    };
    if (delay > 0) {
        proximityTimeout = setTimeout(() => {
            playCue();
            proximityTimer = setInterval(playCue, interval);
        }, delay);
    } else {
        playCue();
        proximityTimer = setInterval(playCue, interval);
    }
}

function playResultSound(won) {
    if (!startAudio()) return;
    if (won) {
        playSweep(523, 523, 0.16, 'sine', 0.075);
        playSweep(659, 659, 0.16, 'sine', 0.075, 0.15);
        playSweep(784, 784, 0.28, 'sine', 0.075, 0.3);
    } else {
        playSweep(220, 140, 0.22, 'triangle', 0.085);
        playSweep(164, 95, 0.32, 'triangle', 0.08, 0.2);
    }
}

function clearSolutionHighlights() {
    clearTimeout(solutionTimer);
    solutionTimer = undefined;
    for (const cell of solutionCells) cell.classList.remove('solution');
    solutionCells = [];
}

function revealEscapeSolution() {
    if (!active) return;
    clearSolutionHighlights();
    const path = findEscapePath(currentMap, currentMap.player, currentMap.exit, currentMap.monster, currentMap.routes);
    if (!path) {
        showStatus('Creator debug: there is no safe route from the current position.');
        return;
    }

    const revision = boardRevision;
    let step = 0;
    showStatus(`Creator debug: revealing the ${path.length}-tile escape route.`);
    const revealNextTile = () => {
        if (revision !== boardRevision || step >= path.length) return;
        const cell = boardCells[path[step]];
        if (cell) {
            cell.classList.add('solution');
            solutionCells.push(cell);
        }
        step += 1;
        if (step < path.length) {
            solutionTimer = setTimeout(revealNextTile, 280);
        } else {
            solutionTimer = undefined;
            showStatus('Creator debug: the safe route is highlighted in yellow.');
        }
    };
    revealNextTile();
}

function drawMap() {
    const { width, height, open, player, monster, exit } = currentMap;
    boardElement.replaceChildren();
    boardCells = new Array(open.length);
    boardElement.style.setProperty('--grid-columns', width);
    boardElement.setAttribute('aria-label', `Level ${wins + 1} maze, ${width} columns and ${height} rows. Use arrow keys to move.`);

    for (let y = 0; y < height; y += 1) {
        const row = document.createElement('div');
        row.className = 'maze-row';
        row.setAttribute('role', 'row');
        for (let x = 0; x < width; x += 1) {
            const index = y * width + x;
            const cell = document.createElement('div');
            cell.className = 'maze-cell';
            cell.setAttribute('role', 'gridcell');
            cell.dataset.index = index;
            let description = 'Open path';
            if (!open[index]) {
                cell.classList.add('wall');
                description = 'Wall';
            }
            if (index === exit) {
                cell.classList.add('exit');
                description = 'Exit';
            }
            if (index === monster) {
                cell.classList.add('monster');
                description = 'Monster';
            }
            if (index === player) {
                cell.classList.add('player');
                description = 'You';
            }
            if (index === player && index === monster) {
                cell.classList.add('caught');
                description = 'Caught';
            }
            cell.setAttribute('aria-label', `Row ${y + 1}, column ${x + 1}: ${description}`);
            boardCells[index] = cell;
            row.appendChild(cell);
        }
        boardElement.appendChild(row);
    }
    levelElement.textContent = String(wins + 1);
    streakElement.textContent = String(wins);
}

function loadMap(message, ambienceDelay = 0) {
    boardRevision += 1;
    clearSolutionHighlights();
    clearTimeout(monsterMoveTimer);
    clearTimeout(exitHoldTimer);
    clearTimeout(suppressClickTimer);
    clearTimeout(roundTransitionTimer);
    monsterMoveTimer = undefined;
    exitHoldTimer = undefined;
    suppressClickTimer = undefined;
    roundTransitionTimer = undefined;
    pointerStart = undefined;
    exitHoldTriggered = false;
    suppressNextClick = false;
    try {
        currentMap = makeEscapeMap(wins + 1);
        active = true;
        drawMap();
        updateProximitySound(ambienceDelay);
        showStatus(message || `Level ${wins + 1}: find the exit. Use the arrow keys or click an adjacent tile.`);
    } catch (error) {
        active = false;
        showStatus(`Could not create a solvable map: ${error.message} Press Retry map to try again.`);
    }
}

function endLevel(won) {
    active = false;
    if (won) {
        wins += 1;
        lastResult = `Escaped! Your win streak is ${wins}.`;
    } else {
        wins = 0;
        lastResult = 'The monster caught you. Your win streak has reset.';
    }
    stopProximitySound();
    playResultSound(won);
    if (!won) {
        boardRevision += 1;
        clearTimeout(monsterMoveTimer);
        monsterMoveTimer = undefined;
        drawMap();
        showStatus(`${lastResult} Loading a fresh map...`);
        roundTransitionTimer = setTimeout(() => {
            roundTransitionTimer = undefined;
            loadMap(`${lastResult} A new randomized level is ready.`, 900);
        }, 450);
        return;
    }
    loadMap(`${lastResult} A new randomized level is ready.`, 900);
}

function movePlayer(direction) {
    if (!active) return;
    if (!direction || Math.abs(direction.dx) + Math.abs(direction.dy) !== 1) return;
    const { width, height, open } = currentMap;
    const x = currentMap.player % width;
    const y = Math.floor(currentMap.player / width);
    const nextX = x + direction.dx;
    const nextY = y + direction.dy;
    if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) return;

    const nextPlayer = nextY * width + nextX;
    if (!open[nextPlayer]) {
        showStatus('That way is blocked. Find another route to the exit.');
        return;
    }
    clearSolutionHighlights();
    startAudio();
    playMovementSound();
    if (nextPlayer === currentMap.monster) {
        currentMap.player = nextPlayer;
        drawMap();
        endLevel(false);
        return;
    }
    currentMap.player = nextPlayer;
    if (nextPlayer === currentMap.exit) {
        endLevel(true);
        return;
    }

    active = false;
    drawMap();
    showStatus('The monster is moving one tile at a time.');
    const turn = boardRevision;
    monsterMoveTimer = setTimeout(() => moveMonster(turn, 2), 140);
}

function moveMonster(turn, movesRemaining) {
    if (turn !== boardRevision || !currentMap) return;
    const { width, open } = currentMap;
    const nextMonster = currentMap.routes[currentMap.player][currentMap.monster];
    if (nextMonster === invalidStep || nextMonster === currentMap.monster) {
        active = true;
        updateProximitySound();
        showStatus('The monster has no clear route. Your turn.');
        return;
    }
    if (!open[nextMonster] || !isAdjacent(currentMap.monster, nextMonster, width)) {
        active = true;
        showStatus('The monster could not make a legal move. Retry the map to continue.');
        return;
    }

    currentMap.monster = nextMonster;
    drawMap();
    updateProximitySound();
    if (currentMap.monster === currentMap.player) {
        endLevel(false);
        return;
    }
    if (movesRemaining > 1) {
        monsterMoveTimer = setTimeout(() => moveMonster(turn, movesRemaining - 1), 140);
        return;
    }

    active = true;
    showStatus('Your move. The monster has finished its turn.');
}

boardElement.addEventListener('click', (event) => {
    if (suppressNextClick) {
        suppressNextClick = false;
        clearTimeout(suppressClickTimer);
        suppressClickTimer = undefined;
        return;
    }
    const cell = event.target.closest('[data-index]');
    if (!cell || !active) return;
    const index = Number(cell.dataset.index);
    const delta = index - currentMap.player;
    const direction = directions.find(({ dx, dy }) => delta === dx + dy * currentMap.width);
    if (direction) movePlayer(direction);
});

boardElement.addEventListener('pointerdown', (event) => {
    clearTimeout(exitHoldTimer);
    exitHoldTriggered = false;
    const cell = event.target.closest('[data-index]');
    if (cell && Number(cell.dataset.index) === currentMap.exit) {
        exitHoldTimer = setTimeout(() => {
            exitHoldTriggered = true;
            revealEscapeSolution();
        }, 650);
    }
    if (event.pointerType === 'touch' || event.pointerType === 'pen') {
        pointerStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    }
});

boardElement.addEventListener('pointerup', (event) => {
    clearTimeout(exitHoldTimer);
    exitHoldTimer = undefined;
    if (exitHoldTriggered) {
        pointerStart = undefined;
        return;
    }
    if (!pointerStart || pointerStart.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - pointerStart.x;
    const deltaY = event.clientY - pointerStart.y;
    pointerStart = undefined;
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 28) return;

    const direction = Math.abs(deltaX) > Math.abs(deltaY)
        ? directions.find(({ dx }) => dx === Math.sign(deltaX))
        : directions.find(({ dy }) => dy === Math.sign(deltaY));
    if (!direction) return;

    event.preventDefault();
    suppressNextClick = true;
    clearTimeout(suppressClickTimer);
    suppressClickTimer = setTimeout(() => {
        suppressNextClick = false;
        suppressClickTimer = undefined;
    }, 700);
    movePlayer(direction);
});

boardElement.addEventListener('pointercancel', () => {
    clearTimeout(exitHoldTimer);
    exitHoldTimer = undefined;
    pointerStart = undefined;
    exitHoldTriggered = false;
});

boardElement.addEventListener('keydown', (event) => {
    const direction = directions.find(({ key, wasd }) => key === event.key || wasd === event.key.toLowerCase());
    if (!direction) return;
    event.preventDefault();
    movePlayer(direction);
});

document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || !['w', 'a', 's', 'd'].includes(event.key.toLowerCase())) return;
    const tagName = event.target.tagName;
    if (event.target.isContentEditable || ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(tagName)) return;
    const direction = directions.find(({ wasd }) => wasd === event.key.toLowerCase());
    event.preventDefault();
    movePlayer(direction);
});

retryButton.addEventListener('click', () => {
    lastResult = '';
    startAudio();
    loadMap(`Fresh map! Your win streak is ${wins}.`);
});

soundButton.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    updateSoundButton();
    if (soundEnabled) {
        if (startAudio()) updateProximitySound();
    } else {
        stopProximitySound();
        audioStatusElement.textContent = 'Sound is off.';
    }
});

fullscreenButton.addEventListener('click', async () => {
    try {
        if (document.fullscreenElement === gameElement) {
            await document.exitFullscreen();
        } else {
            await gameElement.requestFullscreen();
        }
    } catch (error) {
        showStatus(`Could not change full screen mode: ${error.message}`);
    }
});

document.addEventListener('fullscreenchange', () => {
    fullscreenButton.textContent = document.fullscreenElement === gameElement ? 'Exit full screen' : 'Full screen';
});

updateSoundButton();
loadMap();
