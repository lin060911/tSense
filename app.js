
(function () {
    'use strict';

    const setupPanel = document.getElementById('setupPanel');
    const testPanel = document.getElementById('testPanel');
    const resultPanel = document.getElementById('resultPanel');
    const countdownDisplay = document.getElementById('countdownDisplay');
    const startTestBtn = document.getElementById('startTestBtn');
    const nowBtn = document.getElementById('nowBtn');
    const retryBtn = document.getElementById('retryBtn');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    const lights = document.querySelectorAll('.light');
    const resultError = document.getElementById('resultError');
    const resultComment = document.getElementById('resultComment');
    const targetTimeValue = document.getElementById('targetTimeValue');
    const userTimeValue = document.getElementById('userTimeValue');
    const errorPercentValue = document.getElementById('errorPercentValue');
    const interferenceSection = document.getElementById('interferenceSection');
    const errorHint = document.getElementById('errorHint');
    const timeSlider = document.getElementById('timeSlider');
    const timeDisplay = document.getElementById('timeDisplay');
    const sliderMarks = document.querySelectorAll('.slider-mark');
    const toastContainer = document.getElementById('toastContainer');
    const trendCanvas = document.getElementById('trendChart');
    const chartEmpty = document.getElementById('chartEmpty');
    const historyList = document.getElementById('historyList');
    const statBest = document.getElementById('statBest');
    const statAvg = document.getElementById('statAvg');
    const statCount = document.getElementById('statCount');

    const HISTORY_KEY = 'senseOfTime.history.v1';
    const MAX_HISTORY = 20;

    let selectedSeconds = 10;
    let targetTimeMs = 10000;
    let startPerf = 0;
    let endPerf = 0;
    let rafId = null;
    let isTesting = false;
    let isCountdownVisible = true;
    let lightTimeout = null;
    let history = loadHistory();

    function toast(msg, type) {
        type = type || 'info';
        var t = document.createElement('div');
        t.className = 'toast ' + type;
        t.textContent = msg;
        toastContainer.appendChild(t);
        setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2400);
        setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2800);
    }

    function showHint(message) {
        errorHint.textContent = message;
        errorHint.classList.add('visible');
        setTimeout(function () { errorHint.classList.remove('visible'); }, 1500);
    }

    function debounce(fn, wait) {
        var tid = null;
        return function () {
            var ctx = this, args = arguments;
            if (tid) return;
            tid = setTimeout(function () { tid = null; fn.apply(ctx, args); }, wait || 300);
        };
    }

    function loadHistory() {
        try {
            var raw = localStorage.getItem(HISTORY_KEY);
            var data = raw ? JSON.parse(raw) : [];
            return Array.isArray(data) ? data : [];
        } catch (e) { return []; }
    }
    function saveHistory() {
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); }
        catch (e) { toast('历史记录保存失败（存储已满）', 'error'); }
    }
    function addHistoryRecord(record) {
        history.unshift(record);
        if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
        saveHistory();
    }
    function clearHistory() {
        history = [];
        saveHistory();
        renderHistory();
        drawTrend();
        toast('历史记录已清空', 'info');
    }

    function formatDisplay(seconds) {
        if (seconds >= 60) {
            var m = Math.floor(seconds / 60), s = seconds % 60;
            return s === 0 ? { text: m, unit: '分钟' } : { text: m + '分钟' + s, unit: '秒' };
        }
        return { text: seconds, unit: '秒' };
    }
    function updateTimeDisplay(seconds) {
        selectedSeconds = seconds;
        targetTimeMs = seconds * 1000;
        var d = formatDisplay(seconds);
        timeDisplay.innerHTML = d.text + '<span>' + d.unit + '</span>';
        countdownDisplay.textContent = seconds;
        timeSlider.setAttribute('aria-valuenow', String(seconds));
        sliderMarks.forEach(function (mark) {
            mark.classList.remove('active');
            if (parseInt(mark.dataset.value, 10) === seconds) mark.classList.add('active');
        });
    }

    function startCountdown() {
        startPerf = performance.now();
        isCountdownVisible = true;
        countdownDisplay.classList.add('blink');

        function tick() {
            var elapsed = performance.now() - startPerf;
            var remain = targetTimeMs - elapsed;
            var secsLeft = Math.max(0, Math.ceil(remain / 1000));
            if (isCountdownVisible) countdownDisplay.textContent = String(secsLeft);
            if (remain <= 0) {
                countdownDisplay.textContent = '0';
                return; 
            }
            rafId = requestAnimationFrame(tick);
        }
        rafId = requestAnimationFrame(tick);
    }

    function cancelTimers() {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        if (lightTimeout) { clearTimeout(lightTimeout); lightTimeout = null; }
    }

    function startInterferenceLights() {
        var patterns = [
            { getFreq: function () { return 600 + Math.random() * 800; } },
            { getFreq: function (p) { return 1400 - 800 * p; } },
            { getFreq: function (p) { return 600 + 800 * p; } }
        ];
        var pat = patterns[Math.floor(Math.random() * patterns.length)];
        var t0 = performance.now();
        var idx = 0;

        function schedule() {
            if (!isTesting) return;
            var prog = Math.min((performance.now() - t0) / targetTimeMs, 1);
            var delay = pat.getFreq(prog);
            delay = Math.max(600, Math.min(1400, delay));
            lightTimeout = setTimeout(function () {
                if (!isTesting) return;
                lights.forEach(function (l) { l.classList.remove('active'); });
                lights[idx].classList.add('active');
                idx = (idx + 1) % lights.length;
                schedule();
            }, delay);
        }
        schedule();
    }

    function startTest() {
        if (selectedSeconds < 10) { showHint('时间不能少于10秒！'); return; }
        setupPanel.style.display = 'none';
        testPanel.style.display = 'block';
        resultPanel.style.display = 'none';

        isTesting = true;
        isCountdownVisible = true;
        interferenceSection.classList.remove('visible');
        interferenceSection.setAttribute('aria-hidden', 'true');
        countdownDisplay.textContent = String(selectedSeconds);
        countdownDisplay.classList.remove('blink');
        countdownDisplay.style.opacity = '1';
        lights.forEach(function (l) { l.classList.remove('active'); });
        nowBtn.disabled = true;

        setTimeout(function () {
            startCountdown();
            setTimeout(function () {
                if (!isTesting) return;
                countdownDisplay.classList.remove('blink');
                countdownDisplay.style.opacity = '0';
                isCountdownVisible = false;
                interferenceSection.classList.add('visible');
                interferenceSection.setAttribute('aria-hidden', 'false');
                startInterferenceLights();
                nowBtn.disabled = false;
                nowBtn.focus();
            }, 3000);
        }, 1000);
    }

    var debouncedNow = debounce(function () {
        if (!isTesting || nowBtn.disabled) return;
        endPerf = performance.now();
        isTesting = false;
        cancelTimers();
        lights.forEach(function (l) { l.classList.remove('active'); });
        calculateResult();
    }, 250);

    function handleNowClick() { debouncedNow(); }

    function calculateResult() {
        var actual = targetTimeMs;
        var user = endPerf - startPerf;
        var err = user - actual;
        var absErr = Math.abs(err);
        var errPct = (absErr / actual) * 100;

        addHistoryRecord({
            target: actual,
            user: Math.round(user),
            error: Math.round(err),
            absError: Math.round(absErr),
            errorPct: Number(errPct.toFixed(1)),
            sign: err >= 0 ? '+' : '-',
            ts: Date.now()
        });
        renderHistory();
        drawTrend();
        showResult(err, absErr, errPct, user, actual);
    }

function showResult(err, absErr, errPct, user, actual) {
    testPanel.style.display = 'none';
    resultPanel.style.display = 'flex';
    nowBtn.disabled = true;

    var sign = err >= 0 ? '+' : '';
    resultError.textContent = sign + Math.round(absErr) + ' ms';

    var comment = '';
    if (errPct < 1) comment = '🎯 时间感知大师！😮';
    else if (errPct < 3) comment = '👍 非常准确！🥰';
    else if (errPct < 5) comment = '👌 表现不错☺️';
    else if (errPct < 10) comment = '🤔 可以更好😐';
    else if (errPct < 20) comment = '💪 继续练习🤨';
    else comment = '😖 菜就多练🥱';
    resultComment.textContent = comment;

    targetTimeValue.textContent = (actual / 1000).toFixed(3) + ' 秒 (' + Math.round(actual) + ' ms)';
    userTimeValue.textContent = (user / 1000).toFixed(3) + ' 秒 (' + Math.round(user) + ' ms)';
    errorPercentValue.textContent = (err >= 0 ? '+' : '-') + errPct.toFixed(1) + '%';
}

    function retryTest() {
        cancelTimers();
        isTesting = false;
        isCountdownVisible = true;
        lights.forEach(function (l) { l.classList.remove('active'); });
        countdownDisplay.classList.remove('blink');
        countdownDisplay.style.opacity = '1';
        interferenceSection.classList.remove('visible');
        interferenceSection.setAttribute('aria-hidden', 'true');
        countdownDisplay.textContent = String(selectedSeconds);
        nowBtn.disabled = true;

        setupPanel.style.display = 'block';
        testPanel.style.display = 'none';
        resultPanel.style.display = 'none';
        startTestBtn.focus();
    }

    function errPctOf(r) {
        if (typeof r.errorPct === 'number' && isFinite(r.errorPct)) return r.errorPct;
        var abs = Math.abs(r.error != null ? r.error : (r.absError || 0));
        return r.target ? (abs / r.target) * 100 : 0;
    }

    function fmtDate(ts) {
        var d = new Date(ts);
        var p = function (n) { return n < 10 ? '0' + n : n; };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    function renderHistory() {
        historyList.innerHTML = '';
        statCount.textContent = String(history.length);
        if (history.length === 0) {
            clearHistoryBtn.disabled = true;
            return;
        }
        clearHistoryBtn.disabled = false;
        var best = null, sum = 0;
        history.forEach(function (r, i) {
            if (i < 20) {
                var li = document.createElement('li');
                li.className = 'history-item';
                var cls = r.error === 0 ? 'zero' : (r.error > 0 ? 'pos' : 'neg');
                li.innerHTML =
                    '<span class="hi-time">' + (r.target / 1000) + 's → ' + (r.user / 1000).toFixed(2) + 's</span>' +
                    '<span class="hi-err ' + cls + '">' + (r.sign === '-' ? '−' : r.sign) + r.absError + 'ms (' + r.sign + r.errorPct + '%)</span>' +
                    '<span class="hi-date">' + fmtDate(r.ts) + '</span>';
                historyList.appendChild(li);
            }
            var pct = errPctOf(r);
            if (best === null || pct < best) best = pct;
            sum += pct;
        });
        statBest.textContent = best.toFixed(1) + '%';
        statAvg.textContent = (sum / history.length).toFixed(1) + '%';
    }

    function drawTrend() {
        var ctx = trendCanvas.getContext('2d');
        if (!ctx) { chartEmpty.style.display = 'block'; return; }
        var dpr = window.devicePixelRatio || 1;
        var cssW = trendCanvas.clientWidth || 760;
        var cssH = trendCanvas.clientHeight || 260;
        trendCanvas.width = cssW * dpr;
        trendCanvas.height = cssH * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        var data = history.slice(0, MAX_HISTORY).slice().reverse(); 
        if (data.length < 2) {
            chartEmpty.style.display = 'block';
            if (data.length === 1) {
                chartEmpty.style.display = 'none';
                drawSinglePoint(ctx, cssW, cssH, data[0]);
            }
            return;
        }
        chartEmpty.style.display = 'none';

        var pad = { top: 24, right: 20, bottom: 36, left: 52 };
        var vals = data.map(function (r) { return r.errorPct; });
        var minV = Math.min.apply(null, vals), maxV = Math.max.apply(null, vals);
        if (minV === maxV) { minV -= 1; maxV += 1; }
        minV = Math.max(0, Math.floor(minV - 1));
        maxV = Math.ceil(maxV + 1);
        var graphW = cssW - pad.left - pad.right;
        var graphH = cssH - pad.top - pad.bottom;
        var xAt = function (i) { return pad.left + (data.length === 1 ? graphW / 2 : (i / (data.length - 1)) * graphW); };
        var yAt = function (v) { return pad.top + graphH - ((v - minV) / (maxV - minV)) * graphH; };

        ctx.strokeStyle = '#e9ecef'; ctx.lineWidth = 1;
        ctx.fillStyle = '#6c757d'; ctx.font = '12px -apple-system,BlinkMacSystemFont,sans-serif';
        var steps = 4;
        for (var s = 0; s <= steps; s++) {
            var v = minV + (maxV - minV) * (s / steps);
            var y = yAt(v);
            ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(cssW - pad.right, y); ctx.stroke();
            ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
            ctx.fillText(v.toFixed(0) + '%', pad.left - 8, y);
        }
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        var labelIdxs = [0];
        if (data.length > 2) labelIdxs.push(Math.floor((data.length - 1) / 2));
        labelIdxs.push(data.length - 1);
        labelIdxs.forEach(function (i) {
            ctx.fillText((data[i].target / 1000) + 's', xAt(i), cssH - pad.bottom + 10);
        });

        ctx.strokeStyle = '#007bff'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
        ctx.beginPath();
        data.forEach(function (r, i) { var x = xAt(i), y = yAt(r.errorPct); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
        ctx.stroke();

        data.forEach(function (r, i) {
            var x = xAt(i), y = yAt(r.errorPct);
            ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2);
            ctx.fillStyle = r.error === 0 ? '#198754' : (r.error > 0 ? '#dc3545' : '#0d6efd');
            ctx.fill(); ctx.strokeStyle = 'white'; ctx.lineWidth = 1.5; ctx.stroke();
        });

        if (minV <= 0 && maxV >= 0) {
            var y0 = yAt(0);
            ctx.strokeStyle = '#198754'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(pad.left, y0); ctx.lineTo(cssW - pad.right, y0); ctx.stroke();
            ctx.setLineDash([]);
        }
    }

    function drawSinglePoint(ctx, cssW, cssH, r) {
        var x = cssW / 2, y = cssH / 2;
        ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#007bff'; ctx.fill();
        ctx.fillStyle = '#6c757d'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('首次记录：' + r.errorPct + '%', x, y + 28);
    }

    timeSlider.addEventListener('input', function () { updateTimeDisplay(parseInt(timeSlider.value, 10)); });
    sliderMarks.forEach(function (mark) {
        mark.addEventListener('click', function () {
            var v = parseInt(mark.dataset.value, 10);
            timeSlider.value = String(v); updateTimeDisplay(v);
        });
        mark.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                var v = parseInt(mark.dataset.value, 10);
                timeSlider.value = String(v); updateTimeDisplay(v);
            }
        });
    });

    startTestBtn.addEventListener('click', startTest);
    nowBtn.addEventListener('click', handleNowClick);
    retryBtn.addEventListener('click', retryTest);
    clearHistoryBtn.addEventListener('click', function () {
        if (history.length === 0) return;
        if (confirm('确定要清空全部历史记录吗？')) clearHistory();
    });

    document.addEventListener('keydown', function (e) {
        if (e.target.tagName === 'INPUT') return;
        if (e.key === ' ') {
            e.preventDefault();
            if (isTesting && !nowBtn.disabled) handleNowClick();
            else if (setupPanel.style.display !== 'none') startTest();
        } else if (e.key === 'Enter') {
            if (setupPanel.style.display !== 'none') startTest();
        } else if (e.key === 'Escape') {
            retryTest();
        }
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(drawTrend, 150);
    });

    function init() {
        updateTimeDisplay(10);
        renderHistory();
        drawTrend();
        if (history.length > 0) toast('已加载 ' + history.length + ' 条历史记录', 'info');
    }
    init();
})();
