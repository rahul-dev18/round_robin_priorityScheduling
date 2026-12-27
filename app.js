(() => {
  "use strict";

  // Distinct high-contrast color palette suited to dark navy theme
  const PROCESS_COLORS = [
    { solid: "#0ea5e9", gradStart: "#0284c7", gradEnd: "#38bdf8", soft: "rgba(56, 189, 248, 0.22)" },
    { solid: "#8b5cf6", gradStart: "#6d28d9", gradEnd: "#a78bfa", soft: "rgba(167, 139, 250, 0.22)" },
    { solid: "#14b8a6", gradStart: "#0f766e", gradEnd: "#2dd4bf", soft: "rgba(45, 212, 191, 0.22)" },
    { solid: "#f59e0b", gradStart: "#b45309", gradEnd: "#fbbf24", soft: "rgba(251, 191, 36, 0.22)" },
    { solid: "#ec4899", gradStart: "#be185d", gradEnd: "#f472b6", soft: "rgba(244, 114, 182, 0.22)" },
    { solid: "#6366f1", gradStart: "#4338ca", gradEnd: "#818cf8", soft: "rgba(129, 140, 248, 0.22)" },
    { solid: "#10b981", gradStart: "#047857", gradEnd: "#34d399", soft: "rgba(52, 211, 153, 0.22)" },
    { solid: "#f97316", gradStart: "#c2410c", gradEnd: "#fb923c", soft: "rgba(251, 146, 60, 0.22)" }
  ];

  const DEFAULT_PROCESSES = [
    { id: "P1", burstTime: 5 },
    { id: "P2", burstTime: 3 },
    { id: "P3", burstTime: 8 },
    { id: "P4", burstTime: 2 }
  ];
  const DEFAULT_TIME_QUANTUM = 3;

  // Application State
  const state = {
    processConfigs: [], // [{ id, burstTime, colorIndex }]
    timeQuantum: DEFAULT_TIME_QUANTUM,

    cll: new CircularLinkedList(),
    processMap: new Map(), // id -> live record
    currentNode: null,

    clock: 0,
    round: 1,
    remainingInRound: 0,
    completedCount: 0,
    totalRoundsCompleted: 0,
    contextSwitches: 0,
    lastExecutedPid: null,

    gantt: [],       // [{ slice, pid, start, end, duration, remainingAfter, completed, color }]
    logs: [],        // [{ round, pid, start, end, duration, remainingAfter, completed, opDesc }]
    selectedSlice: null,

    status: "ready", // "ready" | "running" | "paused" | "completed"
    started: false,
    timerId: null,

    lastPositions: new Map(), // id -> { x, y }
    ghostNode: null,          // { id, x, y, color, caseLabel }
    ghostTimerId: null,
    toastTimerId: null,
    activeEdge: null,         // { fromId, toId }
    edgeTimerId: null,
    lastOpHtml: ""
  };

  // DOM References
  const dom = {
    simStatusPill: document.getElementById("simStatusPill"),
    simStatusText: document.getElementById("simStatusText"),
    btnResetDefaultTop: document.getElementById("btnResetDefaultTop"),

    kpiTotalProcesses: document.getElementById("kpiTotalProcesses"),
    kpiTimeQuantum: document.getElementById("kpiTimeQuantum"),
    kpiCurrentTime: document.getElementById("kpiCurrentTime"),
    kpiRoundSub: document.getElementById("kpiRoundSub"),
    kpiCompleted: document.getElementById("kpiCompleted"),
    kpiRemainingSub: document.getElementById("kpiRemainingSub"),
    kpiAvgWaiting: document.getElementById("kpiAvgWaiting"),
    kpiAvgTurnaround: document.getElementById("kpiAvgTurnaround"),

    lockBadge: document.getElementById("lockBadge"),
    timeQuantumInput: document.getElementById("timeQuantumInput"),
    btnDecQuantum: document.getElementById("btnDecQuantum"),
    btnIncQuantum: document.getElementById("btnIncQuantum"),
    quantumChips: Array.from(document.querySelectorAll(".chip-btn")),

    addProcessForm: document.getElementById("addProcessForm"),
    processIdInput: document.getElementById("processIdInput"),
    burstTimeInput: document.getElementById("burstTimeInput"),
    btnAddProcess: document.getElementById("btnAddProcess"),
    formError: document.getElementById("formError"),
    processTableBody: document.getElementById("processTableBody"),

    speedSelect: document.getElementById("speedSelect"),
    btnStart: document.getElementById("btnStart"),
    btnNextStep: document.getElementById("btnNextStep"),
    btnPause: document.getElementById("btnPause"),
    btnResume: document.getElementById("btnResume"),
    btnReset: document.getElementById("btnReset"),

    cllSvg: document.getElementById("cllSvg"),
    cllEmptyOverlay: document.getElementById("cllEmptyOverlay"),
    cllToast: document.getElementById("cllToast"),
    ptrCurrentVal: document.getElementById("ptrCurrentVal"),
    ptrLastVal: document.getElementById("ptrLastVal"),
    ptrHeadVal: document.getElementById("ptrHeadVal"),
    ptrSizeVal: document.getElementById("ptrSizeVal"),
    linkChainDisplay: document.getElementById("linkChainDisplay"),
    cllOpText: document.getElementById("cllOpText"),

    ganttMeta: document.getElementById("ganttMeta"),
    ganttEmpty: document.getElementById("ganttEmpty"),
    ganttTrackWrap: document.getElementById("ganttTrackWrap"),
    ganttTrack: document.getElementById("ganttTrack"),
    ganttAxis: document.getElementById("ganttAxis"),
    ganttTooltipBar: document.getElementById("ganttTooltipBar"),
    ganttSeqWrap: document.getElementById("ganttSeqWrap"),
    ganttSeqBody: document.getElementById("ganttSeqBody"),

    logCountBadge: document.getElementById("logCountBadge"),
    executionLog: document.getElementById("executionLog"),

    perfTotalTime: document.getElementById("perfTotalTime"),
    perfContextSwitches: document.getElementById("perfContextSwitches"),
    perfTotalRounds: document.getElementById("perfTotalRounds"),
    perfTableBody: document.getElementById("perfTableBody"),
    perfTableFoot: document.getElementById("perfTableFoot"),
    summaryAvgTAT: document.getElementById("summaryAvgTAT"),
    summaryFormulaTAT: document.getElementById("summaryFormulaTAT"),
    summaryAvgWT: document.getElementById("summaryAvgWT"),
    summaryFormulaWT: document.getElementById("summaryFormulaWT"),
    summaryUtil: document.getElementById("summaryUtil"),

    compareChartSvg: document.getElementById("compareChartSvg"),
    compareTableBody: document.getElementById("compareTableBody")
  };

  // Helpers
  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getColor(colorIndex) {
    return PROCESS_COLORS[colorIndex % PROCESS_COLORS.length];
  }

  function suggestNextProcessId() {
    let n = state.processConfigs.length + 1;
    const existing = new Set(state.processConfigs.map((p) => p.id.toUpperCase()));
    while (existing.has(`P${n}`)) {
      n += 1;
    }
    return `P${n}`;
  }

  function clearTimers() {
    if (state.timerId !== null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function clearVisualTimers() {
    if (state.ghostTimerId !== null) {
      clearTimeout(state.ghostTimerId);
      state.ghostTimerId = null;
    }
    if (state.toastTimerId !== null) {
      clearTimeout(state.toastTimerId);
      state.toastTimerId = null;
    }
    if (state.edgeTimerId !== null) {
      clearTimeout(state.edgeTimerId);
      state.edgeTimerId = null;
    }
    state.ghostNode = null;
    state.activeEdge = null;
    dom.cllToast.hidden = true;
  }

  function showToast(text) {
    if (state.toastTimerId !== null) {
      clearTimeout(state.toastTimerId);
    }
    dom.cllToast.textContent = text;
    dom.cllToast.hidden = false;
    state.toastTimerId = setTimeout(() => {
      dom.cllToast.hidden = true;
      state.toastTimerId = null;
    }, 1850);
  }

  // Initialization & Reset
  function loadDefaultExample() {
    state.processConfigs = DEFAULT_PROCESSES.map((p, idx) => ({
      id: p.id,
      burstTime: p.burstTime,
      colorIndex: idx
    }));
    state.timeQuantum = DEFAULT_TIME_QUANTUM;
    dom.timeQuantumInput.value = String(DEFAULT_TIME_QUANTUM);
    dom.formError.textContent = "";
    resetSimulation();
  }

  function resetSimulation() {
    clearTimers();
    clearVisualTimers();

    state.cll.clear();
    state.processMap.clear();

    for (const cfg of state.processConfigs) {
      const record = {
        id: cfg.id,
        burstTime: cfg.burstTime,
        remainingTime: cfg.burstTime,
        arrivalTime: 0,
        completionTime: null,
        colorIndex: cfg.colorIndex,
        completed: false
      };
      state.cll.insert(record);
      state.processMap.set(cfg.id, record);
    }

    state.currentNode = state.cll.getHead();
    state.clock = 0;
    state.round = 1;
    state.remainingInRound = state.cll.size;
    state.completedCount = 0;
    state.totalRoundsCompleted = 0;
    state.contextSwitches = 0;
    state.lastExecutedPid = null;
    state.gantt = [];
    state.logs = [];
    state.selectedSlice = null;
    state.started = false;
    state.status = state.cll.isEmpty() ? "completed" : "ready";
    state.lastPositions.clear();

    if (state.cll.isEmpty()) {
      state.lastOpHtml = `Ready queue is empty. Add at least one process to begin.`;
    } else {
      const lastId = escapeHtml(state.cll.last.data.id);
      const headId = escapeHtml(state.cll.getHead().data.id);
      state.lastOpHtml = `Circular list initialized with <code>last</code> → <strong>${lastId}</strong> and <code>last.next</code> (head) → <strong>${headId}</strong>. Ready for Round 1.`;
    }

    dom.processIdInput.value = suggestNextProcessId();
    dom.ganttTooltipBar.textContent =
      "Hover or click any execution slice to inspect start time, end time, duration, and remaining burst.";

    renderAll();
  }

  // Core Round Robin Step Execution using the real Circular Singly Linked List
  function executeStep() {
    if (state.cll.isEmpty() || !state.currentNode) {
      finishSimulation();
      return false;
    }

    state.started = true;
    const node = state.currentNode;
    const proc = node.data;
    const prevNodeId = proc.id;
    const stepRound = state.round;

    const startTime = state.clock;
    const execTime = Math.min(state.timeQuantum, proc.remainingTime);
    const endTime = startTime + execTime;

    if (state.lastExecutedPid !== null && state.lastExecutedPid !== proc.id) {
      state.contextSwitches += 1;
    }
    state.lastExecutedPid = proc.id;

    // Update global clock and remaining burst time
    state.clock = endTime;
    proc.remainingTime -= execTime;
    state.remainingInRound -= 1;

    let completed = false;
    let opDesc = "";
    let nextNode = null;

    if (proc.remainingTime === 0) {
      completed = true;
      proc.completed = true;
      proc.completionTime = endTime;
      state.completedCount += 1;

      // Capture visual coordinates before deleting so ghost node dissolves in place
      const prevPos = state.lastPositions.get(proc.id);
      const deleteResult = state.cll.deleteNode(node);
      nextNode = deleteResult.nextNode;
      opDesc = deleteResult.description;

      if (prevPos) {
        if (state.ghostTimerId !== null) clearTimeout(state.ghostTimerId);
        state.ghostNode = {
          id: proc.id,
          x: prevPos.x,
          y: prevPos.y,
          color: getColor(proc.colorIndex),
          deletionCase: deleteResult.deletionCase
        };
        state.ghostTimerId = setTimeout(() => {
          state.ghostNode = null;
          state.ghostTimerId = null;
          renderCLL();
        }, 980);
      }

      showToast(deleteResult.description);
      state.lastOpHtml = `<strong>${escapeHtml(proc.id)}</strong> completed at t = ${endTime}. ${escapeHtml(deleteResult.description)}`;
    } else {
      nextNode = node.next;
      const colorTransition = prevNodeId === nextNode.data.id ? "(only active node — repeats next turn)" : `→ moving pointer to ${nextNode.data.id}`;
      opDesc = `Rotated pointer: current = ${prevNodeId}.next (${nextNode.data.id}).`;
      state.lastOpHtml = `<strong>${escapeHtml(proc.id)}</strong> ran from ${startTime}–${endTime} (rem = ${proc.remainingTime}). <code>current = current.next</code> ${escapeHtml(colorTransition)}.`;

      if (state.edgeTimerId !== null) clearTimeout(state.edgeTimerId);
      state.activeEdge = { fromId: prevNodeId, toId: nextNode.data.id };
      state.edgeTimerId = setTimeout(() => {
        state.activeEdge = null;
        state.edgeTimerId = null;
        renderCLL();
      }, 950);
    }

    // Record Gantt segment
    const slice = {
      slice: state.gantt.length + 1,
      pid: proc.id,
      start: startTime,
      end: endTime,
      duration: execTime,
      remainingAfter: proc.remainingTime,
      completed,
      color: getColor(proc.colorIndex),
      round: stepRound
    };
    state.gantt.push(slice);

    // Record Execution Log entry
    state.logs.push({
      round: stepRound,
      pid: proc.id,
      start: startTime,
      end: endTime,
      duration: execTime,
      remainingAfter: proc.remainingTime,
      completed,
      opDesc
    });

    // Advance current pointer
    state.currentNode = nextNode;

    // Check round boundary / completion
    if (state.cll.isEmpty()) {
      state.totalRoundsCompleted = stepRound;
      finishSimulation();
    } else if (state.remainingInRound === 0) {
      state.round += 1;
      state.remainingInRound = state.cll.size;
    }

    renderAll();
    return true;
  }

  function finishSimulation() {
    clearTimers();
    state.status = "completed";
    state.currentNode = null;
    if (state.totalRoundsCompleted === 0 && state.logs.length > 0) {
      state.totalRoundsCompleted = state.logs[state.logs.length - 1].round;
    }
  }

  function startAutoRun() {
    if (state.cll.isEmpty() || state.status === "completed") return;
    clearTimers();
    state.status = "running";

    // Execute the first step immediately for instant responsive feedback
    const stillActive = executeStep();
    if (!stillActive || state.status === "completed") return;

    const intervalMs = Number(dom.speedSelect.value) || 1050;
    state.timerId = setInterval(() => {
      if (state.status !== "running") {
        clearTimers();
        return;
      }
      const cont = executeStep();
      if (!cont || state.status === "completed") {
        clearTimers();
      }
    }, intervalMs);

    renderControlsAndStatus();
  }

  function pauseSimulation() {
    if (state.status !== "running") return;
    clearTimers();
    state.status = "paused";
    renderControlsAndStatus();
  }

  function resumeSimulation() {
    if (state.status !== "paused" || state.cll.isEmpty()) return;
    startAutoRun();
  }

  // Rendering Coordinator
  function renderAll() {
    renderControlsAndStatus();
    renderKPIs();
    renderProcessTable();
    renderCLL();
    renderGantt();
    renderLog();
    renderPerformance();
    renderQuantumComparison();
  }

  function renderControlsAndStatus() {
    const locked = state.started;
    dom.lockBadge.textContent = locked ? "Locked (Reset to edit)" : "Editable";
    dom.lockBadge.className = `badge ${locked ? "badge-locked" : "badge-info"}`;

    // Status pill
    dom.simStatusPill.classList.remove("is-running", "is-paused", "is-completed");
    if (state.status === "running") {
      dom.simStatusPill.classList.add("is-running");
      dom.simStatusText.textContent = "Running";
    } else if (state.status === "paused") {
      dom.simStatusPill.classList.add("is-paused");
      dom.simStatusText.textContent = "Paused";
    } else if (state.status === "completed") {
      dom.simStatusPill.classList.add("is-completed");
      dom.simStatusText.textContent = "Completed";
    } else {
      dom.simStatusText.textContent = "Ready";
    }

    // Lock inputs during/after simulation until Reset
    dom.timeQuantumInput.disabled = locked;
    dom.btnDecQuantum.disabled = locked || state.timeQuantum <= 1;
    dom.btnIncQuantum.disabled = locked || state.timeQuantum >= 50;
    dom.processIdInput.disabled = locked;
    dom.burstTimeInput.disabled = locked;
    dom.btnAddProcess.disabled = locked;

    for (const chip of dom.quantumChips) {
      const q = Number(chip.dataset.q);
      chip.classList.toggle("active", q === state.timeQuantum);
      chip.disabled = locked;
    }

    // Simulation buttons
    const hasProcesses = state.processConfigs.length > 0;
    dom.btnStart.disabled = !hasProcesses || state.status === "running" || state.status === "paused" || state.status === "completed";
    dom.btnNextStep.disabled = !hasProcesses || state.status === "completed";
    dom.btnPause.disabled = state.status !== "running";
    dom.btnResume.disabled = state.status !== "paused";
    dom.btnReset.disabled = !state.started && state.status === "ready";
  }

  function renderKPIs() {
    const total = state.processConfigs.length;
    const completed = state.completedCount;
    const remainingNodes = state.cll.size;

    dom.kpiTotalProcesses.textContent = String(total);
    dom.kpiTimeQuantum.textContent = String(state.timeQuantum);
    dom.kpiCurrentTime.textContent = String(state.clock);
    dom.kpiCompleted.textContent = `${completed} / ${total}`;
    dom.kpiRemainingSub.textContent = remainingNodes === 0 ? "Queue empty" : `${remainingNodes} active in CLL`;

    if (state.status === "completed") {
      dom.kpiRoundSub.textContent = `Finished in ${state.totalRoundsCompleted} round${state.totalRoundsCompleted === 1 ? "" : "s"}`;
    } else if (!state.started) {
      dom.kpiRoundSub.textContent = `Round 1 · Idle`;
    } else {
      dom.kpiRoundSub.textContent = `Round ${state.round} · Active`;
    }

    if (total > 0 && completed === total) {
      const metrics = computeLiveMetrics();
      dom.kpiAvgWaiting.textContent = metrics.avgWT.toFixed(2);
      dom.kpiAvgTurnaround.textContent = metrics.avgTAT.toFixed(2);
    } else {
      dom.kpiAvgWaiting.textContent = "—";
      dom.kpiAvgTurnaround.textContent = "—";
    }
  }

  function renderProcessTable() {
    const tbody = dom.processTableBody;
    if (state.processConfigs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-dim);padding:18px;">No processes in queue. Add a process above.</td></tr>`;
      return;
    }

    const currentId = state.currentNode ? state.currentNode.data.id : null;

    tbody.innerHTML = state.processConfigs
      .map((cfg) => {
        const rec = state.processMap.get(cfg.id);
        const remaining = rec ? rec.remainingTime : cfg.burstTime;
        const isDone = rec ? rec.completed : false;
        const isCurrent = !isDone && cfg.id === currentId;
        const color = getColor(cfg.colorIndex);

        let statusChip = `<span class="state-chip state-ready">Ready</span>`;
        if (isDone) statusChip = `<span class="state-chip state-done">Done</span>`;
        else if (isCurrent) statusChip = `<span class="state-chip state-active">Current</span>`;

        const rowClass = isDone ? "row-done" : isCurrent ? "row-active" : "";

        return `
          <tr class="${rowClass}">
            <td>
              <span class="pid-badge">
                <span class="pid-dot" style="background:${color.solid};box-shadow:0 0 8px ${color.solid}80;"></span>
                ${escapeHtml(cfg.id)}
              </span>
            </td>
            <td style="font-family:var(--font-mono);">${cfg.burstTime}</td>
            <td style="font-family:var(--font-mono);font-weight:700;color:${isDone ? "var(--emerald)" : "#f8fafc"};">${remaining}</td>
            <td>${statusChip}</td>
            <td class="col-action">
              <button
                type="button"
                class="btn-remove"
                data-remove-id="${escapeHtml(cfg.id)}"
                ${state.started ? "disabled" : ""}
                title="Remove ${escapeHtml(cfg.id)}"
              >
                Remove
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // Geometry helper: exact intersection between a ray from rect center (cx, cy)
  // toward (tx, ty) and the padded rectangle boundary (hw, hh).
  function rectAnchor(cx, cy, hw, hh, tx, ty, pad = 2) {
    const dx = tx - cx;
    const dy = ty - cy;
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
      return { x: cx, y: cy - hh - pad };
    }
    const scaleX = Math.abs(dx) > 0.001 ? (hw + pad) / Math.abs(dx) : Infinity;
    const scaleY = Math.abs(dy) > 0.001 ? (hh + pad) / Math.abs(dy) : Infinity;
    const s = Math.min(scaleX, scaleY);
    return { x: cx + dx * s, y: cy + dy * s };
  }

  function svgEl(tag, attrs = {}, textContent = null) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    if (textContent !== null) {
      el.textContent = textContent;
    }
    return el;
  }

  function renderCLL() {
    const svg = dom.cllSvg;
    const nodes = state.cll.toNodeArray();
    const n = nodes.length;

    const currentNode = state.currentNode;
    const lastNode = state.cll.last;
    const headNode = state.cll.getHead();

    // Update Pointer Inspector
    dom.ptrCurrentVal.textContent = currentNode ? currentNode.data.id : "null";
    dom.ptrLastVal.textContent = lastNode ? lastNode.data.id : "null";
    dom.ptrHeadVal.textContent = headNode ? headNode.data.id : "null";
    dom.ptrSizeVal.textContent = String(n);
    dom.cllOpText.innerHTML = state.lastOpHtml;

    // Update Link Chain Strip
    if (n === 0) {
      dom.linkChainDisplay.innerHTML = `<span class="chain-node is-wrap">EMPTY (last = null)</span>`;
    } else {
      const parts = nodes.map((nd) => {
        const isCurr = currentNode && nd === currentNode;
        const isLast = lastNode && nd === lastNode;
        const suffix = isLast ? " [last]" : "";
        return `<span class="chain-node ${isCurr ? "is-current" : ""}">${escapeHtml(nd.data.id)}${suffix}</span>`;
      });
      parts.push(`<span class="chain-node is-wrap">${escapeHtml(headNode.data.id)} (last.next)</span>`);
      dom.linkChainDisplay.innerHTML = parts.join(`<span class="chain-arrow">→</span>`);
    }

    // Clear SVG
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    // Toggle Empty List Overlay
    if (n === 0) {
      dom.cllEmptyOverlay.hidden = false;
      // If a ghost node is still dissolving, render only it briefly behind overlay
      if (state.ghostNode) {
        drawGhostNode(svg, state.ghostNode, 114, 72);
      }
      return;
    }
    dom.cllEmptyOverlay.hidden = true;

    const W = 720;
    const H = 430;
    const CX = W / 2;
    const CY = H / 2 + 4;

    // Define SVG markers & gradients
    const defs = svgEl("defs");

    const addMarker = (id, color) => {
      const marker = svgEl("marker", {
        id,
        viewBox: "0 0 10 10",
        refX: "8.5",
        refY: "5",
        markerWidth: "7.5",
        markerHeight: "7.5",
        orient: "auto-start-reverse"
      });
      marker.appendChild(svgEl("path", { d: "M 0 1.2 L 9 5 L 0 8.8 z", fill: color }));
      defs.appendChild(marker);
    };

    addMarker("arrowDefault", "#60a5fa");
    addMarker("arrowWrap", "#a78bfa");
    addMarker("arrowActive", "#38bdf8");

    const glow = svgEl("filter", { id: "nodeGlow", x: "-40%", y: "-40%", width: "180%", height: "180%" });
    glow.appendChild(svgEl("feGaussianBlur", { stdDeviation: "4.5", result: "coloredBlur" }));
    const feMerge = svgEl("feMerge");
    feMerge.appendChild(svgEl("feMergeNode", { in: "coloredBlur" }));
    feMerge.appendChild(svgEl("feMergeNode", { in: "SourceGraphic" }));
    glow.appendChild(feMerge);
    defs.appendChild(glow);

    svg.appendChild(defs);

    // Compute node card size & positions
    const nodeW = n <= 4 ? 116 : n <= 6 ? 104 : n <= 8 ? 92 : 82;
    const nodeH = n <= 4 ? 74 : n <= 6 ? 68 : 62;
    const hw = nodeW / 2;
    const hh = nodeH / 2;

    const positions = [];
    if (n === 1) {
      positions.push({ x: CX, y: CY + 12, angle: -Math.PI / 2 });
    } else if (n === 2) {
      positions.push({ x: CX - 165, y: CY, angle: Math.PI });
      positions.push({ x: CX + 165, y: CY, angle: 0 });
    } else {
      const rx = n <= 4 ? 198 : n <= 6 ? 218 : 232;
      const ry = n <= 4 ? 124 : n <= 6 ? 132 : 138;
      // Subtle guide ring
      svg.appendChild(
        svgEl("ellipse", {
          cx: CX,
          cy: CY,
          rx,
          ry,
          fill: "none",
          stroke: "rgba(125, 162, 232, 0.1)",
          "stroke-width": "1.5",
          "stroke-dasharray": "4 6"
        })
      );
      for (let i = 0; i < n; i += 1) {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        positions.push({
          x: CX + rx * Math.cos(angle),
          y: CY + ry * Math.sin(angle),
          angle
        });
      }
    }

    // Center hub badge showing Round & Clock
    if (n >= 2) {
      const hub = svgEl("g");
      hub.appendChild(
        svgEl("circle", {
          cx: CX,
          cy: CY,
          r: 46,
          fill: "rgba(10, 22, 48, 0.85)",
          stroke: "rgba(56, 189, 248, 0.25)",
          "stroke-width": "1.5"
        })
      );
      hub.appendChild(
        svgEl(
          "text",
          {
            x: CX,
            y: CY - 10,
            "text-anchor": "middle",
            fill: "#7dd3fc",
            "font-family": "JetBrains Mono, monospace",
            "font-size": "10",
            "font-weight": "700",
            "letter-spacing": "0.08em"
          },
          `ROUND ${state.round}`
        )
      );
      hub.appendChild(
        svgEl(
          "text",
          {
            x: CX,
            y: CY + 11,
            "text-anchor": "middle",
            fill: "#f8fafc",
            "font-family": "JetBrains Mono, monospace",
            "font-size": "18",
            "font-weight": "800"
          },
          `t = ${state.clock}`
        )
      );
      hub.appendChild(
        svgEl(
          "text",
          {
            x: CX,
            y: CY + 27,
            "text-anchor": "middle",
            fill: "#647aa3",
            "font-family": "JetBrains Mono, monospace",
            "font-size": "9.5"
          },
          `TQ = ${state.timeQuantum}`
        )
      );
      svg.appendChild(hub);
    }

    // Draw directed edges (`node -> node.next`)
    const edgesLayer = svgEl("g");
    for (let i = 0; i < n; i += 1) {
      const fromNode = nodes[i];
      const nextIdx = (i + 1) % n;
      const toNode = nodes[nextIdx];
      const isWrapEdge = fromNode === lastNode;
      const isActiveEdge =
        state.activeEdge &&
        state.activeEdge.fromId === fromNode.data.id &&
        state.activeEdge.toId === toNode.data.id;

      const strokeColor = isActiveEdge ? "#38bdf8" : isWrapEdge ? "#a78bfa" : "#60a5fa";
      const markerId = isActiveEdge ? "url(#arrowActive)" : isWrapEdge ? "url(#arrowWrap)" : "url(#arrowDefault)";
      const edgeClass = isActiveEdge ? "cll-edge-active" : isWrapEdge ? "cll-edge-wrap" : "";

      if (n === 1) {
        // Self-loop arrow arching cleanly over the single node
        const p = positions[0];
        const sx = p.x + 28;
        const sy = p.y - hh - 2;
        const ex = p.x - 28;
        const ey = p.y - hh - 2;
        const pathD = `M ${sx} ${sy} C ${p.x + 115} ${p.y - 148}, ${p.x - 115} ${p.y - 148}, ${ex} ${ey}`;
        edgesLayer.appendChild(
          svgEl("path", {
            d: pathD,
            fill: "none",
            stroke: strokeColor,
            "stroke-width": isActiveEdge ? "3" : "2.5",
            "marker-end": markerId,
            class: edgeClass
          })
        );
        // Label pill
        drawEdgeLabel(edgesLayer, p.x, p.y - 116, "last.next → self", "#a78bfa");
      } else if (n === 2) {
        const p1 = positions[i];
        const p2 = positions[nextIdx];
        const curveSign = i === 0 ? -1 : 1; // 0->1 top, 1->0 bottom
        const startX = p1.x + (i === 0 ? 18 : -18);
        const startY = p1.y + curveSign * (hh + 3);
        const endX = p2.x + (i === 0 ? -18 : 18);
        const endY = p2.y + curveSign * (hh + 3);
        const ctrlX = CX;
        const ctrlY = CY + curveSign * 145;
        const pathD = `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;

        edgesLayer.appendChild(
          svgEl("path", {
            d: pathD,
            fill: "none",
            stroke: strokeColor,
            "stroke-width": isActiveEdge ? "3" : "2.4",
            "marker-end": markerId,
            class: edgeClass
          })
        );

        if (isWrapEdge) {
          drawEdgeLabel(edgesLayer, CX, CY + curveSign * 97, "last.next", "#c4b5fd");
        } else {
          drawEdgeLabel(edgesLayer, CX, CY + curveSign * 97, "next", "#93c5fd");
        }
      } else {
        const p1 = positions[i];
        const p2 = positions[nextIdx];

        // Compute outward quadratic control point along curve normal
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const vecX = mx - CX;
        const vecY = my - CY;
        const vecLen = Math.hypot(vecX, vecY) || 1;
        const bow = n === 3 ? 62 : n === 4 ? 54 : 38;
        const ctrlX = mx + (vecX / vecLen) * bow;
        const ctrlY = my + (vecY / vecLen) * bow;

        const start = rectAnchor(p1.x, p1.y, hw, hh, ctrlX, ctrlY, 3);
        const end = rectAnchor(p2.x, p2.y, hw, hh, ctrlX, ctrlY, 6);
        const pathD = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;

        edgesLayer.appendChild(
          svgEl("path", {
            d: pathD,
            fill: "none",
            stroke: strokeColor,
            "stroke-width": isActiveEdge ? "3.1" : isWrapEdge ? "2.6" : "2.1",
            "marker-end": markerId,
            class: edgeClass
          })
        );

        if (isWrapEdge) {
          // Quadratic midpoint at t = 0.5
          const lx = 0.25 * start.x + 0.5 * ctrlX + 0.25 * end.x;
          const ly = 0.25 * start.y + 0.5 * ctrlY + 0.25 * end.y;
          drawEdgeLabel(edgesLayer, lx, ly, "last.next", "#c4b5fd");
        }
      }
    }
    svg.appendChild(edgesLayer);

    // Optional ghost dissolving node animation
    if (state.ghostNode) {
      drawGhostNode(svg, state.ghostNode, nodeW, nodeH);
    }

    // Draw Nodes
    const nodesLayer = svgEl("g");
    const newPositions = new Map();

    for (let i = 0; i < n; i += 1) {
      const node = nodes[i];
      const proc = node.data;
      const pos = positions[i];
      const color = getColor(proc.colorIndex);
      const isCurrent = node === currentNode;
      const isLast = node === lastNode;
      const progress = Math.max(0, Math.min(1, proc.remainingTime / proc.burstTime));

      newPositions.set(proc.id, { x: pos.x, y: pos.y });

      const g = svgEl("g", {
        class: "cll-node-group",
        transform: `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`
      });

      // Outer pulsing ring for current executing node
      if (isCurrent) {
        g.appendChild(
          svgEl("rect", {
            x: -hw - 7,
            y: -hh - 7,
            width: nodeW + 14,
            height: nodeH + 14,
            rx: 17,
            fill: "none",
            stroke: "#38bdf8",
            "stroke-width": "2.4",
            filter: "url(#nodeGlow)",
            class: "cll-current-ring"
          })
        );
      }

      // Main node body card
      g.appendChild(
        svgEl("rect", {
          x: -hw,
          y: -hh,
          width: nodeW,
          height: nodeH,
          rx: 12,
          fill: isCurrent ? "#102854" : "#0b1a38",
          stroke: isCurrent ? "#38bdf8" : isLast ? "#fbbf24" : color.solid,
          "stroke-width": isCurrent ? "2.4" : isLast ? "2" : "1.6"
        })
      );

      // Top color accent bar inside node
      g.appendChild(
        svgEl("rect", {
          x: -hw + 1,
          y: -hh + 1,
          width: nodeW - 2,
          height: 5,
          rx: 3,
          fill: color.solid
        })
      );

      // Process ID label
      g.appendChild(
        svgEl(
          "text",
          {
            x: -hw + 11,
            y: -hh + 25,
            fill: "#f8fafc",
            "font-family": "JetBrains Mono, monospace",
            "font-size": n <= 6 ? "15.5" : "13.5",
            "font-weight": "800"
          },
          proc.id
        )
      );

      // Small `next` pointer dot/compartment badge
      g.appendChild(
        svgEl("rect", {
          x: hw - 36,
          y: -hh + 13,
          width: 26,
          height: 14,
          rx: 4,
          fill: "rgba(148, 163, 184, 0.14)",
          stroke: "rgba(148, 163, 184, 0.25)",
          "stroke-width": "1"
        })
      );
      g.appendChild(
        svgEl(
          "text",
          {
            x: hw - 23,
            y: -hh + 23.5,
            "text-anchor": "middle",
            fill: "#93a7cc",
            "font-family": "JetBrains Mono, monospace",
            "font-size": "8",
            "font-weight": "600"
          },
          "next"
        )
      );

      // Remaining Burst Time
      g.appendChild(
        svgEl(
          "text",
          {
            x: -hw + 11,
            y: -hh + 45,
            fill: isCurrent ? "#7dd3fc" : "#cbd5e1",
            "font-family": "JetBrains Mono, monospace",
            "font-size": n <= 6 ? "12" : "10.5",
            "font-weight": "600"
          },
          `Rem: ${proc.remainingTime}/${proc.burstTime}`
        )
      );

      // Mini progress bar
      const barW = nodeW - 22;
      g.appendChild(
        svgEl("rect", {
          x: -hw + 11,
          y: hh - 14,
          width: barW,
          height: 5.5,
          rx: 3,
          fill: "rgba(255, 255, 255, 0.1)"
        })
      );
      g.appendChild(
        svgEl("rect", {
          x: -hw + 11,
          y: hh - 14,
          width: Math.max(3, barW * progress),
          height: 5.5,
          rx: 3,
          fill: color.solid
        })
      );

      nodesLayer.appendChild(g);

      // External Pointer Badges (`current` and `last`)
      if (isCurrent || isLast) {
        drawPointerBadges(nodesLayer, pos, hw, hh, isCurrent, isLast, n, CX, CY);
      }
    }

    svg.appendChild(nodesLayer);
    state.lastPositions = newPositions;
  }

  function drawEdgeLabel(parent, x, y, text, color) {
    const w = Math.max(44, text.length * 6.8 + 14);
    const g = svgEl("g");
    g.appendChild(
      svgEl("rect", {
        x: x - w / 2,
        y: y - 10,
        width: w,
        height: 19,
        rx: 6,
        fill: "#071128",
        stroke: color,
        "stroke-width": "1",
        "stroke-opacity": "0.7"
      })
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x,
          y: y + 3.5,
          "text-anchor": "middle",
          fill: color,
          "font-family": "JetBrains Mono, monospace",
          "font-size": "9.5",
          "font-weight": "700"
        },
        text
      )
    );
    parent.appendChild(g);
  }

  function drawGhostNode(svg, ghost, nodeW, nodeH) {
    const hw = nodeW / 2;
    const hh = nodeH / 2;
    const g = svgEl("g", {
      class: "cll-ghost-deleted",
      transform: `translate(${ghost.x.toFixed(1)}, ${ghost.y.toFixed(1)})`
    });
    g.appendChild(
      svgEl("rect", {
        x: -hw,
        y: -hh,
        width: nodeW,
        height: nodeH,
        rx: 12,
        fill: "rgba(136, 19, 55, 0.55)",
        stroke: "#fb7185",
        "stroke-width": "2.2",
        "stroke-dasharray": "5 4"
      })
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x: 0,
          y: -4,
          "text-anchor": "middle",
          fill: "#ffe4e6",
          "font-family": "JetBrains Mono, monospace",
          "font-size": "14",
          "font-weight": "800"
        },
        ghost.id
      )
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x: 0,
          y: 16,
          "text-anchor": "middle",
          fill: "#fda4af",
          "font-family": "JetBrains Mono, monospace",
          "font-size": "9.5",
          "font-weight": "700"
        },
        "REMOVED"
      )
    );
    svg.appendChild(g);
  }

  function drawPointerBadges(layer, pos, hw, hh, isCurrent, isLast, n, CX, CY) {
    // Choose a clean outward direction away from the center
    let dx = 0;
    let dy = 0;
    if (n === 1) {
      dx = 0;
      dy = 1;
    } else if (n === 2) {
      dx = pos.x < CX ? -1 : 1;
      dy = 0;
    } else {
      const vx = pos.x - CX;
      const vy = pos.y - CY;
      const len = Math.hypot(vx, vy) || 1;
      dx = vx / len;
      dy = vy / len;
    }

    const anchor = rectAnchor(pos.x, pos.y, hw, hh, pos.x + dx * 100, pos.y + dy * 100, 1);

    // Distance to badge stack center
    const badges = [];
    if (isCurrent) badges.push({ label: "current", bg: "#0c4a6e", border: "#38bdf8", text: "#e0f2fe" });
    if (isLast) badges.push({ label: "last", bg: "#78350f", border: "#fbbf24", text: "#fef3c7" });

    const pillH = 19;
    const gap = 4;
    const totalH = badges.length * pillH + (badges.length - 1) * gap;
    const dist = n === 1 ? 42 : Math.abs(dx) > Math.abs(dy) ? 46 : 36;

    // Keep badge inside SVG viewBox bounds
    let bx = anchor.x + dx * dist;
    let by = anchor.y + dy * dist;
    bx = Math.max(52, Math.min(668, bx));
    by = Math.max(24, Math.min(406, by));

    const stemColor = isCurrent ? "#38bdf8" : "#fbbf24";
    layer.appendChild(
      svgEl("line", {
        x1: anchor.x.toFixed(1),
        y1: anchor.y.toFixed(1),
        x2: bx.toFixed(1),
        y2: by.toFixed(1),
        stroke: stemColor,
        "stroke-width": "1.6",
        "stroke-dasharray": "3 2"
      })
    );
    layer.appendChild(
      svgEl("circle", {
        cx: anchor.x.toFixed(1),
        cy: anchor.y.toFixed(1),
        r: "3.2",
        fill: stemColor
      })
    );

    badges.forEach((b, idx) => {
      const pillW = Math.max(46, b.label.length * 7.2 + 16);
      const yTop = by - totalH / 2 + idx * (pillH + gap);
      layer.appendChild(
        svgEl("rect", {
          x: bx - pillW / 2,
          y: yTop,
          width: pillW,
          height: pillH,
          rx: 9.5,
          fill: b.bg,
          stroke: b.border,
          "stroke-width": "1.5"
        })
      );
      layer.appendChild(
        svgEl(
          "text",
          {
            x: bx,
            y: yTop + 13,
            "text-anchor": "middle",
            fill: b.text,
            "font-family": "JetBrains Mono, monospace",
            "font-size": "9.5",
            "font-weight": "700"
          },
          b.label
        )
      );
    });
  }

  // Gantt Chart Rendering
  function renderGantt() {
    const slices = state.gantt;
    dom.ganttMeta.textContent = `${slices.length} slice${slices.length === 1 ? "" : "s"} · ${state.clock} unit${state.clock === 1 ? "" : "s"}`;

    if (slices.length === 0) {
      dom.ganttEmpty.hidden = false;
      dom.ganttTrackWrap.hidden = true;
      dom.ganttSeqWrap.hidden = true;
      return;
    }

    dom.ganttEmpty.hidden = true;
    dom.ganttTrackWrap.hidden = false;
    dom.ganttSeqWrap.hidden = false;

    const totalDur = state.clock || 1;

    dom.ganttTrack.innerHTML = slices
      .map((s) => {
        const pct = (s.duration / totalDur) * 100;
        const selected = state.selectedSlice === s.slice ? "is-selected" : "";
        return `
          <div
            class="gantt-block ${selected}"
            data-slice="${s.slice}"
            style="width:${pct.toFixed(4)}%;background:linear-gradient(145deg, ${s.color.gradStart}, ${s.color.gradEnd});"
            title="${escapeHtml(s.pid)}: ${s.start}–${s.end} (duration ${s.duration})"
          >
            ${s.completed ? `<span class="gantt-done-mark">✓</span>` : ""}
            <span class="gantt-pid">${escapeHtml(s.pid)}</span>
            <span class="gantt-dur">${s.start}–${s.end}</span>
          </div>
        `;
      })
      .join("");

    dom.ganttAxis.innerHTML = slices
      .map((s, idx) => {
        const pct = (s.duration / totalDur) * 100;
        const isLast = idx === slices.length - 1;
        return `
          <div class="gantt-tick-segment" style="width:${pct.toFixed(4)}%;">
            <span class="gantt-tick-start">${s.start}</span>
            ${isLast ? `<span class="gantt-tick-end">${s.end}</span>` : ""}
          </div>
        `;
      })
      .join("");

    dom.ganttSeqBody.innerHTML = slices
      .map(
        (s) => `
          <tr>
            <td style="font-family:var(--font-mono);color:var(--text-dim);">#${s.slice}</td>
            <td>
              <span class="pid-badge">
                <span class="pid-dot" style="background:${s.color.solid};"></span>
                ${escapeHtml(s.pid)}
              </span>
            </td>
            <td style="font-family:var(--font-mono);font-weight:700;">${s.start}–${s.end}</td>
            <td style="font-family:var(--font-mono);">${s.duration}</td>
            <td>
              ${
                s.completed
                  ? `<span class="state-chip state-done">Completed</span>`
                  : `<span class="state-chip state-ready">Rem = ${s.remainingAfter}</span>`
              }
            </td>
          </tr>
        `
      )
      .join("");
  }

  function showSliceTooltip(sliceIndex) {
    const s = state.gantt.find((item) => item.slice === sliceIndex);
    if (!s) return;
    dom.ganttTooltipBar.innerHTML = `
      <strong>Slice #${s.slice} (Round ${s.round})</strong> ·
      <strong style="color:${s.color.gradEnd};">${escapeHtml(s.pid)}</strong> executed from
      <code>${s.start}</code> to <code>${s.end}</code> (duration: <strong>${s.duration}</strong>) ·
      ${s.completed ? `<strong style="color:var(--emerald);">Process completed &amp; removed from CLL</strong>` : `Remaining burst time: <strong>${s.remainingAfter}</strong>`}.
    `;
  }

  // Execution Log Rendering (grouped cleanly by Round)
  function renderLog() {
    dom.logCountBadge.textContent = `${state.logs.length} event${state.logs.length === 1 ? "" : "s"}`;

    if (state.logs.length === 0) {
      dom.executionLog.innerHTML = `<div class="log-empty">No execution events yet. Press <strong>Start Simulation</strong> or <strong>Next Step</strong>.</div>`;
      return;
    }

    const grouped = new Map();
    for (const entry of state.logs) {
      if (!grouped.has(entry.round)) grouped.set(entry.round, []);
      grouped.get(entry.round).push(entry);
    }

    let html = "";
    for (const [roundNum, items] of grouped.entries()) {
      html += `<div class="log-round-group">`;
      html += `<div class="log-round-title">Round ${roundNum}:</div>`;
      for (const item of items) {
        const statusPhrase = item.completed
          ? "process completed."
          : `remaining time = ${item.remainingAfter}.`;
        html += `
          <div class="log-item ${item.completed ? "is-completed" : ""}">
            <div class="log-main-line">
              <span>• <strong>${escapeHtml(item.pid)}</strong> executes from <code>${item.start}–${item.end}</code>, ${statusPhrase}</span>
              ${item.completed ? `<span class="done-tag">COMPLETED</span>` : ""}
            </div>
            <div class="log-meta-line">${escapeHtml(item.opDesc)}</div>
          </div>
        `;
      }
      html += `</div>`;
    }

    dom.executionLog.innerHTML = html;
    dom.executionLog.scrollTop = dom.executionLog.scrollHeight;
  }

  // Performance Analysis
  function computeLiveMetrics() {
    let totalTAT = 0;
    let totalWT = 0;
    let doneCount = 0;

    for (const cfg of state.processConfigs) {
      const rec = state.processMap.get(cfg.id);
      if (rec && rec.completed) {
        const tat = rec.completionTime - rec.arrivalTime;
        const wt = tat - rec.burstTime;
        totalTAT += tat;
        totalWT += wt;
        doneCount += 1;
      }
    }

    const n = state.processConfigs.length || 1;
    return {
      doneCount,
      totalTAT,
      totalWT,
      avgTAT: doneCount === state.processConfigs.length ? totalTAT / n : null,
      avgWT: doneCount === state.processConfigs.length ? totalWT / n : null
    };
  }

  function renderPerformance() {
    dom.perfTotalTime.textContent = String(state.clock);
    dom.perfContextSwitches.textContent = String(state.contextSwitches);
    const roundsShown = state.status === "completed" ? state.totalRoundsCompleted : state.started ? state.round : 0;
    dom.perfTotalRounds.textContent = String(roundsShown);

    if (state.processConfigs.length === 0) {
      dom.perfTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:16px;">Add processes to view performance metrics.</td></tr>`;
      dom.perfTableFoot.innerHTML = "";
      dom.summaryAvgTAT.textContent = "—";
      dom.summaryAvgWT.textContent = "—";
      dom.summaryUtil.textContent = "0%";
      return;
    }

    // Find max completion time for proportional stacked bar
    let maxTAT = 1;
    for (const cfg of state.processConfigs) {
      const rec = state.processMap.get(cfg.id);
      if (rec && rec.completed && rec.completionTime > maxTAT) {
        maxTAT = rec.completionTime;
      } else if (cfg.burstTime > maxTAT) {
        maxTAT = cfg.burstTime;
      }
    }

    const rows = state.processConfigs.map((cfg) => {
      const rec = state.processMap.get(cfg.id);
      const color = getColor(cfg.colorIndex);
      if (rec && rec.completed) {
        const ct = rec.completionTime;
        const tat = ct - rec.arrivalTime;
        const wt = tat - rec.burstTime;
        const wtPct = (wt / maxTAT) * 100;
        const btPct = (rec.burstTime / maxTAT) * 100;

        return `
          <tr>
            <td>
              <span class="pid-badge">
                <span class="pid-dot" style="background:${color.solid};"></span>
                ${escapeHtml(cfg.id)}
              </span>
            </td>
            <td style="font-family:var(--font-mono);">${cfg.burstTime}</td>
            <td style="font-family:var(--font-mono);">${ct}</td>
            <td style="font-family:var(--font-mono);color:#c4b5fd;font-weight:700;">${tat}</td>
            <td style="font-family:var(--font-mono);color:var(--amber);font-weight:700;">${wt}</td>
            <td>
              <div class="breakdown-bar" title="Waiting: ${wt} | Burst: ${cfg.burstTime}">
                <div class="bar-wait" style="width:${wtPct.toFixed(1)}%;"></div>
                <div class="bar-burst" style="width:${btPct.toFixed(1)}%;"></div>
              </div>
            </td>
          </tr>
        `;
      }

      return `
        <tr>
          <td>
            <span class="pid-badge">
              <span class="pid-dot" style="background:${color.solid};"></span>
              ${escapeHtml(cfg.id)}
            </span>
          </td>
          <td style="font-family:var(--font-mono);">${cfg.burstTime}</td>
          <td style="font-family:var(--font-mono);color:var(--text-dim);">—</td>
          <td style="font-family:var(--font-mono);color:var(--text-dim);">—</td>
          <td style="font-family:var(--font-mono);color:var(--text-dim);">—</td>
          <td><span style="font-size:0.74rem;color:var(--text-dim);">Pending completion</span></td>
        </tr>
      `;
    });

    dom.perfTableBody.innerHTML = rows.join("");

    const metrics = computeLiveMetrics();
    if (metrics.avgTAT !== null) {
      const n = state.processConfigs.length;
      dom.perfTableFoot.innerHTML = `
        <tr>
          <td>Average</td>
          <td>—</td>
          <td>—</td>
          <td style="font-family:var(--font-mono);color:#c4b5fd;">${metrics.avgTAT.toFixed(2)}</td>
          <td style="font-family:var(--font-mono);color:var(--amber);">${metrics.avgWT.toFixed(2)}</td>
          <td style="font-size:0.74rem;font-weight:500;color:var(--text-muted);">Amber = Wait · Blue = Burst</td>
        </tr>
      `;
      dom.summaryAvgTAT.textContent = metrics.avgTAT.toFixed(2);
      dom.summaryFormulaTAT.textContent = `${metrics.totalTAT} ÷ ${n} processes`;
      dom.summaryAvgWT.textContent = metrics.avgWT.toFixed(2);
      dom.summaryFormulaWT.textContent = `${metrics.totalWT} ÷ ${n} processes`;
      dom.summaryUtil.textContent = "100%";
    } else {
      dom.perfTableFoot.innerHTML = "";
      dom.summaryAvgTAT.textContent = "—";
      dom.summaryFormulaTAT.textContent = `${metrics.doneCount} / ${state.processConfigs.length} completed…`;
      dom.summaryAvgWT.textContent = "—";
      dom.summaryFormulaWT.textContent = `${metrics.doneCount} / ${state.processConfigs.length} completed…`;
      dom.summaryUtil.textContent = state.clock > 0 ? "100%" : "0%";
    }
  }

  // Time Quantum Comparison Chart & Table
  function renderQuantumComparison() {
    const svg = dom.compareChartSvg;
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    if (state.processConfigs.length === 0) {
      dom.compareTableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-dim);padding:16px;">Add processes to compare quantums.</td></tr>`;
      return;
    }

    const baseQuantums = new Set([1, 2, 3, 4, 5, 6, 8, state.timeQuantum]);
    const quantums = Array.from(baseQuantums)
      .filter((q) => q >= 1 && q <= 50)
      .sort((a, b) => a - b)
      .slice(0, 8);

    const results = quantums.map((q) => simulateRoundRobinSummary(state.processConfigs, q));
    const minWT = Math.min(...results.map((r) => r.avgWaitingTime));
    const maxVal = Math.max(1, ...results.map((r) => r.avgTurnaroundTime));

    // Table
    dom.compareTableBody.innerHTML = results
      .map((r) => {
        const isCurrent = r.timeQuantum === state.timeQuantum;
        const isBest = Math.abs(r.avgWaitingTime - minWT) < 0.001;
        return `
          <tr class="${isCurrent ? "is-current-q" : ""}" data-apply-q="${r.timeQuantum}" title="Click to apply Time Quantum = ${r.timeQuantum}">
            <td style="font-family:var(--font-mono);font-weight:700;">
              Q = ${r.timeQuantum}
              ${isCurrent ? `<span style="font-size:0.62rem;color:var(--cyan);margin-left:3px;">●</span>` : ""}
            </td>
            <td style="font-family:var(--font-mono);color:var(--amber);">
              ${r.avgWaitingTime.toFixed(2)}
              ${isBest ? `<span class="best-badge">BEST</span>` : ""}
            </td>
            <td style="font-family:var(--font-mono);color:#c4b5fd;">${r.avgTurnaroundTime.toFixed(2)}</td>
            <td style="font-family:var(--font-mono);">${r.contextSwitches}</td>
            <td style="font-family:var(--font-mono);">${r.totalRounds}</td>
          </tr>
        `;
      })
      .join("");

    // SVG Bar Chart
    const W = 600;
    const H = 260;
    const padL = 42;
    const padR = 16;
    const padT = 22;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const defs = svgEl("defs");
    const gTat = svgEl("linearGradient", { id: "barTat", x1: "0", y1: "0", x2: "0", y2: "1" });
    gTat.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#38bdf8" }));
    gTat.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#6366f1" }));
    const gWt = svgEl("linearGradient", { id: "barWt", x1: "0", y1: "0", x2: "0", y2: "1" });
    gWt.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#fbbf24" }));
    gWt.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#d97706" }));
    defs.appendChild(gTat);
    defs.appendChild(gWt);
    svg.appendChild(defs);

    // Horizontal grid lines
    const steps = 4;
    for (let i = 0; i <= steps; i += 1) {
      const val = (maxVal * i) / steps;
      const y = padT + plotH - (plotH * i) / steps;
      svg.appendChild(
        svgEl("line", {
          x1: padL,
          y1: y,
          x2: W - padR,
          y2: y,
          stroke: "rgba(148, 163, 184, 0.12)",
          "stroke-dasharray": i === 0 ? "none" : "3 4"
        })
      );
      svg.appendChild(
        svgEl(
          "text",
          {
            x: padL - 8,
            y: y + 3.5,
            "text-anchor": "end",
            fill: "#647aa3",
            "font-family": "JetBrains Mono, monospace",
            "font-size": "10"
          },
          val.toFixed(0)
        )
      );
    }

    const groupW = plotW / results.length;
    const barW = Math.min(22, groupW * 0.3);

    results.forEach((r, idx) => {
      const gx = padL + idx * groupW + groupW / 2;
      const isCurrent = r.timeQuantum === state.timeQuantum;

      if (isCurrent) {
        svg.appendChild(
          svgEl("rect", {
            x: gx - groupW * 0.42,
            y: padT - 6,
            width: groupW * 0.84,
            height: plotH + 12,
            rx: 8,
            fill: "rgba(56, 189, 248, 0.1)",
            stroke: "rgba(56, 189, 248, 0.35)",
            "stroke-width": "1"
          })
        );
      }

      const tatH = (r.avgTurnaroundTime / maxVal) * plotH;
      const wtH = (r.avgWaitingTime / maxVal) * plotH;

      // TAT bar
      svg.appendChild(
        svgEl("rect", {
          x: gx - barW - 2,
          y: padT + plotH - tatH,
          width: barW,
          height: tatH,
          rx: 4,
          fill: "url(#barTat)"
        })
      );
      svg.appendChild(
        svgEl(
          "text",
          {
            x: gx - barW / 2 - 2,
            y: padT + plotH - tatH - 5,
            "text-anchor": "middle",
            fill: "#bae6fd",
            "font-family": "JetBrains Mono, monospace",
            "font-size": "8.5"
          },
          r.avgTurnaroundTime.toFixed(1)
        )
      );

      // WT bar
      svg.appendChild(
        svgEl("rect", {
          x: gx + 2,
          y: padT + plotH - wtH,
          width: barW,
          height: wtH,
          rx: 4,
          fill: "url(#barWt)"
        })
      );
      svg.appendChild(
        svgEl(
          "text",
          {
            x: gx + barW / 2 + 2,
            y: padT + plotH - wtH - 5,
            "text-anchor": "middle",
            fill: "#fde68a",
            "font-family": "JetBrains Mono, monospace",
            "font-size": "8.5"
          },
          r.avgWaitingTime.toFixed(1)
        )
      );

      // X-axis label
      svg.appendChild(
        svgEl(
          "text",
          {
            x: gx,
            y: H - 18,
            "text-anchor": "middle",
            fill: isCurrent ? "#38bdf8" : "#93a7cc",
            "font-family": "JetBrains Mono, monospace",
            "font-size": "11",
            "font-weight": isCurrent ? "800" : "600"
          },
          `Q=${r.timeQuantum}`
        )
      );
    });
  }

  // Validation & Input Handlers
  function setTimeQuantum(val) {
    if (state.started) return;
    const parsed = Number(val);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
      dom.formError.textContent = "Time Quantum must be a whole number between 1 and 50.";
      dom.timeQuantumInput.value = String(state.timeQuantum);
      return;
    }
    dom.formError.textContent = "";
    state.timeQuantum = parsed;
    dom.timeQuantumInput.value = String(parsed);
    renderAll();
  }

  function bindEvents() {
    // Quantum controls
    dom.timeQuantumInput.addEventListener("change", (e) => setTimeQuantum(e.target.value));
    dom.btnDecQuantum.addEventListener("click", () => setTimeQuantum(Math.max(1, state.timeQuantum - 1)));
    dom.btnIncQuantum.addEventListener("click", () => setTimeQuantum(Math.min(50, state.timeQuantum + 1)));

    for (const chip of dom.quantumChips) {
      chip.addEventListener("click", () => setTimeQuantum(Number(chip.dataset.q)));
    }

    // Add process form
    dom.addProcessForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (state.started) return;

      const rawId = dom.processIdInput.value.trim();
      const rawBurst = dom.burstTimeInput.value.trim();
      const burst = Number(rawBurst);

      if (!rawId) {
        dom.formError.textContent = "Please enter a Process ID (e.g., P5).";
        dom.processIdInput.focus();
        return;
      }
      if (!/^[a-zA-Z0-9_-]{1,8}$/.test(rawId)) {
        dom.formError.textContent = "Process ID must be 1–8 alphanumeric characters.";
        dom.processIdInput.focus();
        return;
      }
      const duplicate = state.processConfigs.some((p) => p.id.toLowerCase() === rawId.toLowerCase());
      if (duplicate) {
        dom.formError.textContent = `Process "${rawId}" already exists in the queue.`;
        dom.processIdInput.focus();
        return;
      }
      if (!rawBurst || !Number.isInteger(burst) || burst < 1 || burst > 99) {
        dom.formError.textContent = "Burst Time must be an integer between 1 and 99.";
        dom.burstTimeInput.focus();
        return;
      }
      if (state.processConfigs.length >= 10) {
        dom.formError.textContent = "Maximum of 10 processes supported for clear ring visualization.";
        return;
      }

      dom.formError.textContent = "";
      const nextColor =
        state.processConfigs.length === 0
          ? 0
          : Math.max(...state.processConfigs.map((p) => p.colorIndex)) + 1;

      state.processConfigs.push({
        id: rawId.toUpperCase(),
        burstTime: burst,
        colorIndex: nextColor
      });

      dom.burstTimeInput.value = "";
      resetSimulation();
      dom.burstTimeInput.focus();
    });

    // Remove process (delegated)
    dom.processTableBody.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-id]");
      if (!btn || state.started) return;
      const targetId = btn.dataset.removeId;
      state.processConfigs = state.processConfigs.filter((p) => p.id !== targetId);
      dom.formError.textContent = "";
      resetSimulation();
    });

    // Simulation controls
    dom.btnStart.addEventListener("click", () => startAutoRun());
    dom.btnNextStep.addEventListener("click", () => {
      if (state.status === "running") {
        pauseSimulation();
      }
      executeStep();
    });
    dom.btnPause.addEventListener("click", () => pauseSimulation());
    dom.btnResume.addEventListener("click", () => resumeSimulation());
    dom.btnReset.addEventListener("click", () => resetSimulation());
    dom.btnResetDefaultTop.addEventListener("click", () => loadDefaultExample());

    // Speed change while running
    dom.speedSelect.addEventListener("change", () => {
      if (state.status === "running") {
        clearTimers();
        const intervalMs = Number(dom.speedSelect.value) || 1050;
        state.timerId = setInterval(() => {
          if (state.status !== "running") {
            clearTimers();
            return;
          }
          const cont = executeStep();
          if (!cont || state.status === "completed") {
            clearTimers();
          }
        }, intervalMs);
      }
    });

    // Gantt slice hover & click inspection
    dom.ganttTrack.addEventListener("mouseover", (e) => {
      const block = e.target.closest("[data-slice]");
      if (!block) return;
      showSliceTooltip(Number(block.dataset.slice));
    });
    dom.ganttTrack.addEventListener("click", (e) => {
      const block = e.target.closest("[data-slice]");
      if (!block) return;
      const sliceNum = Number(block.dataset.slice);
      state.selectedSlice = sliceNum;
      showSliceTooltip(sliceNum);
      for (const el of dom.ganttTrack.querySelectorAll(".gantt-block")) {
        el.classList.toggle("is-selected", Number(el.dataset.slice) === sliceNum);
      }
    });

    // Click row in Quantum Comparison table to apply that TQ
    dom.compareTableBody.addEventListener("click", (e) => {
      const row = e.target.closest("[data-apply-q]");
      if (!row) return;
      const q = Number(row.dataset.applyQ);
      if (q < 1 || q > 50) return;
      state.timeQuantum = q;
      dom.timeQuantumInput.value = String(q);
      dom.formError.textContent = "";
      resetSimulation();
    });
  }

  // Boot
  bindEvents();
  loadDefaultExample();
})();
