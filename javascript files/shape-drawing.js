const canvas = document.querySelector('#drawing-canvas');
const context = canvas.getContext('2d');
const shapeSelect = document.querySelector('#shape-select');
const penColorInput = document.querySelector('#pen-color');
const statusMessage = document.querySelector('#shape-status');
const results = document.querySelector('#shape-results');
const resultScore = document.querySelector('#result-score');
const resultMessage = document.querySelector('#result-message');
const retryButton = document.querySelector('#retry-drawing');

const strokes = [];
const secretPoints = [];
const maxNonPerfectScore = 100 - Number.EPSILON * 100;
let currentStroke = null;
let currentSecretPoint = null;
let activePointerId = null;
let secretModeEnabled = false;
let isFinished = false;
let canvasWidth = 0;
let canvasHeight = 0;
let selectPressTimer = null;
let selectPressOrigin = null;
let longPressTriggered = false;
let keyboardSequenceKey = null;
let keyboardSequenceTimer = null;
let scoreAudioContext = null;

function redrawCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const previousWidth = canvasWidth;
    const previousHeight = canvasHeight;
    const pixelRatio = window.devicePixelRatio || 1;
    canvasWidth = bounds.width;
    canvasHeight = bounds.height;

    if (previousWidth > 0 && previousHeight > 0) {
        for (const stroke of strokes) {
            for (const point of stroke) {
                point.x *= canvasWidth / previousWidth;
                point.y *= canvasHeight / previousHeight;
            }
        }
        for (const point of secretPoints) {
            point.x *= canvasWidth / previousWidth;
            point.y *= canvasHeight / previousHeight;
        }
    }

    canvas.width = Math.round(canvasWidth * pixelRatio);
    canvas.height = Math.round(canvasHeight * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, canvasWidth, canvasHeight);
    context.save();
    context.strokeStyle = penColorInput.value;
    context.lineWidth = 4;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const stroke of strokes) {
        if (stroke.length === 0) {
            continue;
        }
        context.beginPath();
        context.moveTo(stroke[0].x, stroke[0].y);
        for (let index = 1; index < stroke.length; index += 1) {
            context.lineTo(stroke[index].x, stroke[index].y);
        }
        context.stroke();
    }
    if (secretModeEnabled && secretPoints.length === 1) {
        context.beginPath();
        context.fillStyle = 'rgba(15, 118, 110, 0.75)';
        context.arc(secretPoints[0].x, secretPoints[0].y, 4, 0, Math.PI * 2);
        context.fill();
    }
    context.restore();
}

function getCanvasPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function startStroke(event) {
    if (isFinished || currentStroke !== null || event.button !== 0) {
        return;
    }
    event.preventDefault();
    if (secretModeEnabled) {
        currentSecretPoint = getCanvasPoint(event);
        activePointerId = event.pointerId;
        canvas.setPointerCapture(event.pointerId);
        return;
    }

    currentStroke = [getCanvasPoint(event)];
    activePointerId = event.pointerId;
    strokes.push(currentStroke);
    shapeSelect.disabled = true;
    penColorInput.disabled = true;
    canvas.setPointerCapture(event.pointerId);
    statusMessage.textContent = 'Keep drawing, then lift your finger or release the mouse to score it.';
    redrawCanvas();
}

function continueStroke(event) {
    if (secretModeEnabled || currentStroke === null || event.pointerId !== activePointerId || isFinished) {
        return;
    }
    event.preventDefault();
    const point = getCanvasPoint(event);
    const previousPoint = currentStroke[currentStroke.length - 1];
    if (Math.hypot(point.x - previousPoint.x, point.y - previousPoint.y) > 0) {
        currentStroke.push(point);
        redrawCanvas();
    }
}

function finishStroke(event) {
    if (secretModeEnabled && currentSecretPoint !== null && event.pointerId === activePointerId) {
        currentSecretPoint = null;
        activePointerId = null;
        addSecretPoint(getCanvasPoint(event));
        return;
    }
    if (currentStroke === null || event.pointerId !== activePointerId) {
        return;
    }
    currentStroke = null;
    activePointerId = null;
    finishAttempt();
}

function cancelStroke(event) {
    if (secretModeEnabled && currentSecretPoint !== null && event.pointerId === activePointerId) {
        currentSecretPoint = null;
        activePointerId = null;
        return;
    }
    finishStroke(event);
}

function getMeasuredPoints() {
    const points = [];
    for (const stroke of strokes) {
        for (let index = 0; index < stroke.length; index += 1) {
            const point = stroke[index];
            if (index === 0) {
                points.push(point);
                continue;
            }

            const previousPoint = stroke[index - 1];
            const distance = Math.hypot(point.x - previousPoint.x, point.y - previousPoint.y);
            const steps = Math.max(1, Math.ceil(distance));
            for (let step = 1; step <= steps; step += 1) {
                const progress = step / steps;
                points.push({
                    x: previousPoint.x + (point.x - previousPoint.x) * progress,
                    y: previousPoint.y + (point.y - previousPoint.y) * progress
                });
            }
        }
    }
    return points;
}

function activateSecretMode() {
    if (isFinished || currentStroke !== null || strokes.length > 0) {
        return;
    }
    secretModeEnabled = true;
    secretPoints.length = 0;
    shapeSelect.disabled = true;
    penColorInput.disabled = true;
    canvas.classList.add('secret-ready');
    redrawCanvas();
}

function createSecretShape(firstPoint, secondPoint) {
    const deltaX = secondPoint.x - firstPoint.x;
    const deltaY = secondPoint.y - firstPoint.y;
    const distance = Math.hypot(deltaX, deltaY);
    if (distance < 30) {
        return null;
    }

    if (shapeSelect.value === 'line') {
        return [firstPoint, secondPoint];
    }

    if (shapeSelect.value === 'circle') {
        const steps = 512;
        return Array.from({ length: steps + 1 }, (_, index) => {
            const angle = (index / steps) * Math.PI * 2;
            return {
                x: firstPoint.x + Math.cos(angle) * distance,
                y: firstPoint.y + Math.sin(angle) * distance
            };
        });
    }

    const corners = [
        { x: firstPoint.x + deltaX, y: firstPoint.y + deltaY },
        { x: firstPoint.x - deltaY, y: firstPoint.y + deltaX },
        { x: firstPoint.x - deltaX, y: firstPoint.y - deltaY },
        { x: firstPoint.x + deltaY, y: firstPoint.y - deltaX },
        { x: firstPoint.x + deltaX, y: firstPoint.y + deltaY }
    ];
    const points = [];
    for (let edge = 0; edge < corners.length - 1; edge += 1) {
        const start = corners[edge];
        const end = corners[edge + 1];
        for (let step = 0; step < 32; step += 1) {
            const progress = step / 32;
            points.push({
                x: start.x + (end.x - start.x) * progress,
                y: start.y + (end.y - start.y) * progress
            });
        }
    }
    points.push(corners[corners.length - 1]);
    return points;
}

function addSecretPoint(point) {
    if (secretPoints.length === 0) {
        secretPoints.push(point);
        redrawCanvas();
        return;
    }

    const secretShape = createSecretShape(secretPoints[0], point);
    if (secretShape === null) {
        return;
    }

    secretModeEnabled = false;
    canvas.classList.remove('secret-ready');
    strokes.push(secretShape);
    redrawCanvas();
    finishAttempt();
}

function clearSelectPressTimer() {
    if (selectPressTimer !== null) {
        window.clearTimeout(selectPressTimer);
        selectPressTimer = null;
    }
}

function beginSelectLongPress(event) {
    if (event.pointerType !== 'touch' || isFinished || strokes.length > 0) {
        return;
    }
    clearSelectPressTimer();
    longPressTriggered = false;
    selectPressOrigin = { x: event.clientX, y: event.clientY };
    selectPressTimer = window.setTimeout(() => {
        selectPressTimer = null;
        longPressTriggered = true;
        activateSecretMode();
    }, 3000);
}

function continueSelectLongPress(event) {
    if (selectPressOrigin === null || event.pointerType !== 'touch') {
        return;
    }
    if (Math.hypot(event.clientX - selectPressOrigin.x, event.clientY - selectPressOrigin.y) > 12) {
        clearSelectPressTimer();
        selectPressOrigin = null;
    }
}

function endSelectLongPress(event) {
    clearSelectPressTimer();
    selectPressOrigin = null;
    if (longPressTriggered) {
        event.preventDefault();
        window.setTimeout(() => {
            longPressTriggered = false;
        }, 0);
    }
}

function handleSecretKeyboardSequence(event) {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) {
        return;
    }

    const key = event.key.toLowerCase();
    if (key === 'g') {
        keyboardSequenceKey = 'g';
        if (keyboardSequenceTimer !== null) {
            window.clearTimeout(keyboardSequenceTimer);
        }
        keyboardSequenceTimer = window.setTimeout(() => {
            keyboardSequenceKey = null;
            keyboardSequenceTimer = null;
        }, 1000);
        return;
    }

    if (key === 'h' && keyboardSequenceKey === 'g') {
        if (keyboardSequenceTimer !== null) {
            window.clearTimeout(keyboardSequenceTimer);
            keyboardSequenceTimer = null;
        }
        keyboardSequenceKey = null;
        activateSecretMode();
        return;
    }

    keyboardSequenceKey = null;
    if (keyboardSequenceTimer !== null) {
        window.clearTimeout(keyboardSequenceTimer);
        keyboardSequenceTimer = null;
    }
}

function clamp(value, minimum = 0, maximum = 1) {
    return Math.max(minimum, Math.min(maximum, value));
}

function getCircleScore(points) {
    const endpointGap = Math.hypot(
        points[0].x - points[points.length - 1].x,
        points[0].y - points[points.length - 1].y
    );
    const circlePoints = endpointGap <= 0.5 ? points.slice(0, -1) : points;
    const center = circlePoints.reduce((sum, point) => ({
        x: sum.x + point.x / circlePoints.length,
        y: sum.y + point.y / circlePoints.length
    }), { x: 0, y: 0 });
    const radii = circlePoints.map(point => Math.hypot(point.x - center.x, point.y - center.y));
    const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length;
    if (radius < 10) {
        return 0;
    }

    const radialError = Math.sqrt(radii.reduce((sum, value) => sum + (value - radius) ** 2, 0) / radii.length);
    const coverage = new Array(48).fill(false);
    for (const point of circlePoints) {
        const angle = (Math.atan2(point.y - center.y, point.x - center.x) + Math.PI * 2) % (Math.PI * 2);
        coverage[Math.floor(angle / (Math.PI * 2) * coverage.length) % coverage.length] = true;
    }

    const coverageRatio = coverage.filter(Boolean).length / coverage.length;
    const closureRatio = Math.hypot(
        points[0].x - points[points.length - 1].x,
        points[0].y - points[points.length - 1].y
    ) / radius;
    const isPerfect = coverageRatio >= 0.98 && radialError <= 0.001 && closureRatio <= 0.000001;
    if (isPerfect) {
        return 100;
    }

    const radialScore = clamp(1 - radialError / (radius * 0.08));
    const closureScore = clamp(1 - closureRatio / 0.2);
    return Math.min(maxNonPerfectScore, 100 * radialScore * (0.65 + 0.35 * coverageRatio) * closureScore);
}

function getSquareScore(points) {
    const center = points.reduce((sum, point) => ({
        x: sum.x + point.x / points.length,
        y: sum.y + point.y / points.length
    }), { x: 0, y: 0 });
    let realMoment = 0;
    let imaginaryMoment = 0;
    for (const point of points) {
        const x = point.x - center.x;
        const y = point.y - center.y;
        realMoment += x ** 4 - 6 * x * x * y * y + y ** 4;
        imaginaryMoment += 4 * x * y * (x * x - y * y);
    }
    if (Math.hypot(realMoment, imaginaryMoment) < 1) {
        return 0;
    }

    const angle = (Math.atan2(imaginaryMoment, realMoment) - Math.PI) / 4;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const projectedPoints = points.map(point => {
        const x = point.x - center.x;
        const y = point.y - center.y;
        return { u: x * cosine + y * sine, v: -x * sine + y * cosine };
    });
    const bounds = projectedPoints.reduce((result, point) => ({
        left: Math.min(result.left, point.u),
        right: Math.max(result.right, point.u),
        top: Math.min(result.top, point.v),
        bottom: Math.max(result.bottom, point.v)
    }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
    const width = bounds.right - bounds.left;
    const height = bounds.bottom - bounds.top;
    const side = Math.max(width, height);
    if (side < 15) {
        return 0;
    }

    const coverage = new Array(64).fill(false);
    const errors = projectedPoints.map(point => {
        const outsideU = Math.max(bounds.left - point.u, 0, point.u - bounds.right);
        const outsideV = Math.max(bounds.top - point.v, 0, point.v - bounds.bottom);
        const distance = outsideU > 0 || outsideV > 0
            ? Math.hypot(outsideU, outsideV)
            : Math.min(point.u - bounds.left, bounds.right - point.u, point.v - bounds.top, bounds.bottom - point.v);
        const edges = [
            { distance: Math.abs(point.v - bounds.top), position: (point.u - bounds.left) / width },
            { distance: Math.abs(point.u - bounds.right), position: 1 + (point.v - bounds.top) / height },
            { distance: Math.abs(point.v - bounds.bottom), position: 2 + (bounds.right - point.u) / width },
            { distance: Math.abs(point.u - bounds.left), position: 3 + (bounds.bottom - point.v) / height }
        ];
        const nearestEdge = edges.reduce((nearest, edge) => edge.distance < nearest.distance ? edge : nearest);
        const position = ((nearestEdge.position % 4) + 4) % 4 / 4;
        coverage[Math.floor(position * coverage.length) % coverage.length] = true;
        return distance;
    });
    const averageError = errors.reduce((sum, error) => sum + error, 0) / errors.length;
    const sortedErrors = [...errors].sort((first, second) => first - second);
    const percentile95Error = sortedErrors[Math.floor((sortedErrors.length - 1) * 0.95)];
    const coverageRatio = coverage.filter(Boolean).length / coverage.length;
    const sideRatioError = Math.abs(width - height) / side;
    const closureRatio = Math.hypot(
        points[0].x - points[points.length - 1].x,
        points[0].y - points[points.length - 1].y
    ) / side;
    const isPerfect = coverageRatio >= 0.98 &&
        averageError <= 0.001 &&
        percentile95Error <= 0.003 &&
        sideRatioError <= 0.000001 &&
        closureRatio <= 0.000001;
    if (isPerfect) {
        return 100;
    }

    const edgeScore = clamp(1 - averageError / (side * 0.08));
    const squareScore = clamp(1 - sideRatioError / 0.15);
    const closureScore = clamp(1 - closureRatio / 0.2);
    return Math.min(maxNonPerfectScore, 100 * edgeScore * squareScore * closureScore * (0.65 + 0.35 * coverageRatio));
}

function getLineScore(points) {
    const start = points[0];
    const end = points[points.length - 1];
    const deltaX = end.x - start.x;
    const deltaY = end.y - start.y;
    const length = Math.hypot(deltaX, deltaY);
    if (length < 10) {
        return 0;
    }

    const coverage = new Array(32).fill(false);
    const errors = points.map(point => {
        const progress = clamp(((point.x - start.x) * deltaX + (point.y - start.y) * deltaY) / (length * length));
        coverage[Math.min(coverage.length - 1, Math.floor(progress * coverage.length))] = true;
        const closestX = start.x + progress * deltaX;
        const closestY = start.y + progress * deltaY;
        return Math.hypot(point.x - closestX, point.y - closestY);
    });
    const averageError = errors.reduce((sum, error) => sum + error, 0) / errors.length;
    const sortedErrors = [...errors].sort((first, second) => first - second);
    const percentile95Error = sortedErrors[Math.floor((sortedErrors.length - 1) * 0.95)];
    const coverageRatio = coverage.filter(Boolean).length / coverage.length;
    const isPerfect = coverageRatio >= 0.98 && averageError <= 0.000001 && percentile95Error <= 0.000003;
    if (isPerfect) {
        return 100;
    }

    const straightnessScore = clamp(1 - averageError / (length * 0.03));
    return Math.min(maxNonPerfectScore, 100 * straightnessScore * coverageRatio);
}

function calculateAccuracy() {
    const points = getMeasuredPoints();
    if (points.length < 2) {
        return 0;
    }
    if (shapeSelect.value === 'circle') {
        return getCircleScore(points);
    }
    if (shapeSelect.value === 'square') {
        return getSquareScore(points);
    }
    return getLineScore(points);
}

function getPerformanceMessage(score) {
    if (score === 100) {
        return 'Perfect! Your parents are framing the score. Cousin Timmy says he got 101%.';
    }
    if (score >= 80) {
        return 'So close! Your parents say, “Excellent!” Cousin Timmy claims he did better while asleep.';
    }
    if (score >= 60) {
        return 'Nice work! Your parents are proud. Cousin Timmy just became a professor of circles.';
    }
    if (score >= 40) {
        return 'A good start! Your parents mention Timmy got 99.9%. Timmy refuses to show the paper.';
    }
    if (score > 0) {
        return 'A rough round! Your parents suggest asking Cousin Timmy for tips. He brought a 400-slide deck.';
    }
    return '0%! Your parents say it is only practice. Cousin Timmy somehow scored 110% and is now teaching geometry.';
}

function playScoreSound(score) {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
        return;
    }
    if (scoreAudioContext === null) {
        scoreAudioContext = new AudioContextConstructor();
    }
    if (scoreAudioContext.state === 'suspended') {
        scoreAudioContext.resume();
    }

    const sounds = score === 100
        ? [{ frequency: 523.25 }, { frequency: 659.25 }, { frequency: 783.99 }, { frequency: 1046.5 }]
        : score >= 80
            ? [{ frequency: 523.25 }, { frequency: 659.25 }, { frequency: 783.99 }]
            : score >= 60
                ? [{ frequency: 440 }, { frequency: 554.37 }]
                : score >= 40
                    ? [{ frequency: 349.23 }, { frequency: 329.63 }]
                    : score > 0
                        ? [{ frequency: 440 }, { frequency: 349.23 }, { frequency: 261.63 }]
                        : [{ frequency: 110, endFrequency: 55, duration: 0.55, waveform: 'triangle' }];
    const startTime = scoreAudioContext.currentTime;

    sounds.forEach((sound, index) => {
        const start = startTime + index * 0.14;
        const duration = sound.duration || 0.12;
        const oscillator = scoreAudioContext.createOscillator();
        const gain = scoreAudioContext.createGain();
        oscillator.type = sound.waveform || 'sine';
        oscillator.frequency.setValueAtTime(sound.frequency, start);
        if (sound.endFrequency) {
            oscillator.frequency.exponentialRampToValueAtTime(sound.endFrequency, start + duration);
        }
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.09, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscillator.connect(gain);
        gain.connect(scoreAudioContext.destination);
        oscillator.start(start);
        oscillator.stop(start + duration + 0.02);
    });
}

function finishAttempt() {
    if (strokes.length === 0 || isFinished) {
        return;
    }
    isFinished = true;
    const score = calculateAccuracy();
    resultScore.textContent = String(score);
    resultMessage.textContent = getPerformanceMessage(score);
    results.hidden = false;
    statusMessage.textContent = 'Attempt complete. Press Retry when you want another chance.';
    playScoreSound(score);
}

function retryAttempt() {
    strokes.length = 0;
    secretPoints.length = 0;
    currentStroke = null;
    currentSecretPoint = null;
    activePointerId = null;
    secretModeEnabled = false;
    isFinished = false;
    shapeSelect.disabled = false;
    penColorInput.disabled = false;
    canvas.classList.remove('secret-ready');
    results.hidden = true;
    statusMessage.textContent = 'Draw your chosen shape in one stroke. Lift to see your score.';
    redrawCanvas();
}

canvas.addEventListener('pointerdown', startStroke);
canvas.addEventListener('pointermove', continueStroke);
canvas.addEventListener('pointerup', finishStroke);
canvas.addEventListener('pointercancel', cancelStroke);
canvas.addEventListener('lostpointercapture', finishStroke);
shapeSelect.addEventListener('pointerdown', beginSelectLongPress);
window.addEventListener('pointermove', continueSelectLongPress);
window.addEventListener('pointerup', endSelectLongPress);
window.addEventListener('pointercancel', endSelectLongPress);
shapeSelect.addEventListener('click', event => {
    if (!longPressTriggered) {
        return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    longPressTriggered = false;
});
shapeSelect.addEventListener('change', () => {
    statusMessage.textContent = `Draw a ${shapeSelect.value} in one stroke. Lift to see your score.`;
});
retryButton.addEventListener('click', retryAttempt);
document.addEventListener('keydown', handleSecretKeyboardSequence);
window.addEventListener('resize', redrawCanvas);

redrawCanvas();
