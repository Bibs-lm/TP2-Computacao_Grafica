(function () {
  /* ═══════════════════════════════════════════════════
     SETUP DO CANVAS
     ═══════════════════════════════════════════════════ */
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  function resizeCanvasToDisplaySize() {
    const rect = canvas.getBoundingClientRect();
    canvas.width  = Math.round(rect.width);
    canvas.height = Math.round(rect.height);
    redraw();
  }

  /* ═══════════════════════════════════════════════════
     ESTADO GLOBAL
     ═══════════════════════════════════════════════════ */
  let objects    = [];    // objetos desenhados
  let selectedIds = new Set();
  let nextId = 1;
  const uid = () => "o" + nextId++;

  /** Ferramenta ativa */
  let tool = null;

  /** Retângulo de recorte atual */
  let lastClipRect = null;

  /** Estado de drag para retas, círculos e recorte */
  let drag = null;

  /**
   * Estado de coleta de pontos para curvas paramétricas.
   * curvePoints: array dos pontos já clicados
   * curveNeeded: quantos pontos a curva precisa (4 para ambas)
   * curveType: 'hermite' | 'interpolada'
   */
  let curvePoints = [];
  let curveNeeded = 0;
  let curveType   = null;

  /* ═══════════════════════════════════════════════════
     CORES
     ═══════════════════════════════════════════════════ */
  const COL_DDA        = "#2e7d32";
  const COL_DDA_SEL    = "#1b5e20";
  const COL_BRES       = "#ef6c00";
  const COL_BRES_SEL   = "#e65100";
  const COL_CIRCLE     = "#0d47a1";
  const COL_CIRCLE_SEL = "#0a3d7a";
  const COL_CLIP_CS    = "#ff8a80";
  const COL_CLIP_LB    = "#6d1b2b";
  const COL_SELECT_BOX = "rgba(0, 105, 92, 0.75)";
  // TP2 — curvas paramétricas
  const COL_HERMITE        = "#7b1fa2";   // roxo
  const COL_HERMITE_SEL    = "#4a148c";
  const COL_INTERP         = "#c62828";   // vermelho escuro
  const COL_INTERP_SEL     = "#7f0000";
  const COL_CURVE_GHOST    = "rgba(120,120,120,0.55)";
  const COL_CTRL_DOT       = "#f57f17";
  const COL_CTRL_LINE      = "rgba(245,127,23,0.5)";

  const PIXEL_SIZE = 2;

  /* ═══════════════════════════════════════════════════
     HISTÓRICO (undo / redo)
     ═══════════════════════════════════════════════════ */
  const past = [], future = [];

  function cloneObj(o) {
    const c = { ...o };
    if (o.pts) c.pts = o.pts.map(p => ({ ...p }));
    return c;
  }
  const cloneAll = arr => arr.map(cloneObj);

  function snapshotState() {
    return {
      objects: cloneAll(objects),
      lastClipRect: lastClipRect ? { ...lastClipRect } : null,
      selectedIds: [...selectedIds],
      nextId,
    };
  }
  function restoreState(s) {
    objects      = cloneAll(s.objects);
    lastClipRect = s.lastClipRect ? { ...s.lastClipRect } : null;
    selectedIds  = new Set(s.selectedIds);
    nextId       = s.nextId;
  }
  function pushHistory() {
    past.push(snapshotState());
    if (past.length > 100) past.shift();
    future.length = 0;
    updateUndoBtns();
  }
  function undo() {
    if (!past.length) return;
    future.push(snapshotState());
    restoreState(past.pop());
    redraw(); updateUndoBtns();
  }
  function redo() {
    if (!future.length) return;
    past.push(snapshotState());
    restoreState(future.pop());
    redraw(); updateUndoBtns();
  }
  function updateUndoBtns() {
    const u = document.getElementById("btn-undo");
    const r = document.getElementById("btn-redo");
    if (u) u.disabled = !past.length;
    if (r) r.disabled = !future.length;
  }

  /* ═══════════════════════════════════════════════════
     UTILITÁRIOS DE COORDENADAS
     ═══════════════════════════════════════════════════ */
  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width  / rect.width),
      y: (e.clientY - rect.top)  * (canvas.height / rect.height),
    };
  }

  /* ═══════════════════════════════════════════════════
     BOUNDING BOX
     ═══════════════════════════════════════════════════ */
  function bbox(o) {
    if (o.type === "line") return {
      xmin: Math.min(o.x1,o.x2), ymin: Math.min(o.y1,o.y2),
      xmax: Math.max(o.x1,o.x2), ymax: Math.max(o.y1,o.y2),
    };
    if (o.type === "ellipse") return {
      xmin: o.cx-o.rx, ymin: o.cy-o.ry,
      xmax: o.cx+o.rx, ymax: o.cy+o.ry,
    };
    if (o.type === "hermite" || o.type === "interpolada") {
      const xs = o.pts.map(p => p.x), ys = o.pts.map(p => p.y);
      return {
        xmin: Math.min(...xs), ymin: Math.min(...ys),
        xmax: Math.max(...xs), ymax: Math.max(...ys),
      };
    }
    return null;
  }
  const rectsIntersect = (a, b) =>
    !(a.xmax < b.xmin || a.xmin > b.xmax || a.ymax < b.ymin || a.ymin > b.ymax);

  /* ═══════════════════════════════════════════════════
     GERAÇÃO DE PIXELS
     ═══════════════════════════════════════════════════ */
  function getObjectPixels(o) {
    if (o.type === "line") {
      return o.algo === "dda"
        ? ddaLine(o.x1, o.y1, o.x2, o.y2)
        : bresenhamLine(o.x1, o.y1, o.x2, o.y2);
    }
    if (o.type === "ellipse") {
      return Math.abs(o.rx - o.ry) < 1e-6
        ? bresenhamCircle(o.cx, o.cy, o.rx)
        : midpointEllipse(o.cx, o.cy, o.rx, o.ry);
    }
    if (o.type === "hermite")     return hermiteCubic(o.pts);
    if (o.type === "interpolada") return interpolatedCubic(o.pts);
    return [];
  }

  /* ═══════════════════════════════════════════════════
     COR DE CADA OBJETO
     ═══════════════════════════════════════════════════ */
  function objectColor(o, sel) {
    switch (o.type) {
      case "line":
        if (o.fromCircle) return sel ? COL_CIRCLE_SEL : COL_CIRCLE;
        return o.algo === "dda"
          ? (sel ? COL_DDA_SEL    : COL_DDA)
          : (sel ? COL_BRES_SEL   : COL_BRES);
      case "ellipse":     return sel ? COL_CIRCLE_SEL : COL_CIRCLE;
      case "hermite":     return sel ? COL_HERMITE_SEL : COL_HERMITE;
      case "interpolada": return sel ? COL_INTERP_SEL  : COL_INTERP;
      default:            return "#888";
    }
  }

  /* ═══════════════════════════════════════════════════
     DESENHO DE PIXELS
     ═══════════════════════════════════════════════════ */
  function drawPixels(pixels, color) {
    ctx.fillStyle = color;
    const s = PIXEL_SIZE;
    for (const p of pixels) {
      if (p.x >= 0 && p.x < canvas.width && p.y >= 0 && p.y < canvas.height)
        ctx.fillRect(p.x, p.y, s, s);
    }
  }

  /* ═══════════════════════════════════════════════════
     REDRAW PRINCIPAL
     ═══════════════════════════════════════════════════ */
  function redraw() {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Retângulo de recorte
    if (lastClipRect) {
      const r = lastClipRect;
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = r.algo === "cs" ? COL_CLIP_CS : COL_CLIP_LB;
      ctx.lineWidth   = 2;
      ctx.strokeRect(r.xmin, r.ymin, r.xmax - r.xmin, r.ymax - r.ymin);
      ctx.setLineDash([]);
    }

    // Objetos
    for (const o of objects) {
      const sel = selectedIds.has(o.id);
      drawPixels(getObjectPixels(o), objectColor(o, sel));
    }

    // Caixas de seleção
    for (const id of selectedIds) {
      const o = objects.find(x => x.id === id);
      if (!o) continue;
      const b = bbox(o);
      if (!b) continue;
      ctx.strokeStyle = COL_SELECT_BOX;
      ctx.lineWidth   = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(b.xmin-2, b.ymin-2, b.xmax-b.xmin+4, b.ymax-b.ymin+4);
      ctx.setLineDash([]);
    }

    // Preview de drag (retas/círculo/recorte)
    if (drag && drag.preview) {
      let previewColor = "#888";
      if (tool === "dda")         previewColor = COL_DDA;
      else if (tool === "bresenham")   previewColor = COL_BRES;
      else if (tool === "circunferencia") previewColor = COL_CIRCLE;
      else if (tool === "recorte-cs")  previewColor = COL_CLIP_CS;
      else if (tool === "recorte-lb")  previewColor = COL_CLIP_LB;
      else if (tool === "select")      previewColor = COL_SELECT_BOX;

      ctx.strokeStyle = previewColor;
      ctx.lineWidth   = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      if (drag.kind === "line") {
        ctx.moveTo(drag.x0, drag.y0);
        ctx.lineTo(drag.x1, drag.y1);
      } else if (drag.kind === "circle") {
        const r = Math.hypot(drag.x1-drag.x0, drag.y1-drag.y0);
        ctx.arc(drag.x0, drag.y0, r, 0, Math.PI*2);
      } else {
        const rx0 = Math.min(drag.x0, drag.x1), ry0 = Math.min(drag.y0, drag.y1);
        ctx.rect(rx0, ry0, Math.abs(drag.x1-drag.x0), Math.abs(drag.y1-drag.y0));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Preview de coleta de pontos para curvas
    drawCurveCollectionPreview();
  }

  /* ═══════════════════════════════════════════════════
     PREVIEW VISUAL DA COLETA DE PONTOS DAS CURVAS
     ═══════════════════════════════════════════════════ */
  function drawCurveCollectionPreview() {
    if (!curveType || curvePoints.length === 0) return;

    const pts  = curvePoints;
    const col  = curveType === "hermite" ? COL_HERMITE : COL_INTERP;
    const n    = pts.length;

    // Linhas auxiliares entre pontos já clicados
    ctx.save();
    ctx.strokeStyle = COL_CTRL_LINE;
    ctx.lineWidth   = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pontos já coletados
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i === 0 ? col : COL_CTRL_DOT;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 5, 0, Math.PI*2);
      ctx.fill();
      // Número do ponto
      ctx.fillStyle = "#333";
      ctx.font = "bold 11px system-ui";
      ctx.fillText(String(i+1), pts[i].x + 8, pts[i].y - 5);
    }

    // Preview da curva quando já temos pontos suficientes menos 1
    // (mostra a curva "tentativa" com o mouse como último ponto)
    if (n === curveNeeded - 1 && mousePos) {
      const previewPts = [...pts, mousePos];
      let pixels;
      try {
        pixels = curveType === "hermite"
          ? hermiteCubic(previewPts)
          : interpolatedCubic(previewPts);
      } catch(e) { pixels = []; }
      ctx.fillStyle = COL_CURVE_GHOST;
      const s = PIXEL_SIZE;
      for (const p of pixels) ctx.fillRect(p.x, p.y, s, s);
    }

    // Instrução no topo
    const remaining = curveNeeded - n;
    const names = curveType === "hermite"
      ? ["ponto inicial", "ponto final", "alça de tangente inicial", "alça de tangente final"]
      : ["p0", "p1", "p2", "p3"];
    const hint = `Clique para definir ${names[n]} (${remaining} restante${remaining!==1?"s":""})`;
    ctx.fillStyle = col;
    ctx.font = "bold 13px system-ui";
    ctx.fillText(hint, 14, canvas.height - 14);

    ctx.restore();
  }

  /* Posição do mouse para preview */
  let mousePos = null;

  /* ═══════════════════════════════════════════════════
     TRANSFORMAÇÕES (TP1 — mantidas)
     ═══════════════════════════════════════════════════ */
  function selectionCentroid() {
    const sel = objects.filter(o => selectedIds.has(o.id));
    if (!sel.length) return null;
    let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
    for (const o of sel) {
      const b = bbox(o); if (!b) continue;
      minX=Math.min(minX,b.xmin); minY=Math.min(minY,b.ymin);
      maxX=Math.max(maxX,b.xmax); maxY=Math.max(maxY,b.ymax);
    }
    return Number.isFinite(minX) ? {x:(minX+maxX)/2, y:(minY+maxY)/2} : null;
  }

  function transformPoint(x, y, pivot, kind, params) {
    const px=pivot.x, py=pivot.y, dx=x-px, dy=y-py;
    if (kind==="translate")  return {x:x+params.dx, y:y+params.dy};
    if (kind==="rotate") {
      const c=Math.cos(params.rad), s=Math.sin(params.rad);
      return {x:px+dx*c-dy*s, y:py+dx*s+dy*c};
    }
    if (kind==="scale")      return {x:px+dx*params.sx, y:py+dy*params.sy};
    if (kind==="reflectX")   return {x, y:2*py-y};
    if (kind==="reflectY")   return {x:2*px-x, y};
    if (kind==="reflectXY")  return {x:px+(y-py), y:py+(x-px)};
    return {x, y};
  }

  function applyTransformToObject(o, pivot, kind, params) {
    if (o.type === "line") {
      const p1 = transformPoint(o.x1,o.y1,pivot,kind,params);
      const p2 = transformPoint(o.x2,o.y2,pivot,kind,params);
      o.x1=p1.x; o.y1=p1.y; o.x2=p2.x; o.y2=p2.y;
    } else if (o.type === "ellipse") {
      const c = transformPoint(o.cx,o.cy,pivot,kind,params);
      o.cx=c.x; o.cy=c.y;
      if (kind==="scale") { o.rx*=Math.abs(params.sx); o.ry*=Math.abs(params.sy); }
    } else if (o.type === "hermite" || o.type === "interpolada") {
      // Transforma cada ponto de controle
      o.pts = o.pts.map(p => transformPoint(p.x,p.y,pivot,kind,params));
    }
  }

  function applyTransform(kind, params) {
    const pivot = selectionCentroid();
    if (!pivot) return;
    for (const o of objects)
      if (selectedIds.has(o.id)) applyTransformToObject(o, pivot, kind, params);
    redraw();
  }

  /* ═══════════════════════════════════════════════════
     RECORTE (TP1 — mantido)
     ═══════════════════════════════════════════════════ */
  function ellipseToSegments(o, n) {
    const segs = [];
    for (let i=0;i<n;i++) {
      const t0=(2*Math.PI*i)/n, t1=(2*Math.PI*(i+1))/n;
      segs.push({x1:o.cx+o.rx*Math.cos(t0), y1:o.cy+o.ry*Math.sin(t0),
                 x2:o.cx+o.rx*Math.cos(t1), y2:o.cy+o.ry*Math.sin(t1)});
    }
    return segs;
  }

  function performClip(algo, rx0, ry0, rx1, ry1) {
    const xmin=Math.min(rx0,rx1), ymin=Math.min(ry0,ry1);
    const xmax=Math.max(rx0,rx1), ymax=Math.max(ry0,ry1);
    if (xmax-xmin<2 || ymax-ymin<2) return;
    pushHistory();
    const fn = algo==="cs" ? cohenSutherlandClip : liangBarskyClip;
    const newObjects = [];
    for (const o of objects) {
      if (o.type === "line") {
        const r = fn(o.x1,o.y1,o.x2,o.y2,xmin,ymin,xmax,ymax);
        if (r.ok) {
          const seg = {...o, x1:r.x0, y1:r.y0, x2:r.x1, y2:r.y1};
          newObjects.push(seg);
        }
      } else if (o.type === "ellipse") {
        for (const s of ellipseToSegments(o, 72)) {
          const r = fn(s.x1,s.y1,s.x2,s.y2,xmin,ymin,xmax,ymax);
          if (r.ok) newObjects.push({id:uid(),type:"line",
            x1:r.x0,y1:r.y0,x2:r.x1,y2:r.y1,algo:"bresenham",fromCircle:true});
        }
      } else if (o.type === "hermite" || o.type === "interpolada") {
        // Rasteriza a curva e filtra pixels dentro da janela
        const pixels = getObjectPixels(o).filter(
          p => p.x>=xmin && p.x<=xmax && p.y>=ymin && p.y<=ymax
        );
        // Reagrupa pixels contíguos como micro-segmentos Bresenham
        if (pixels.length > 0) {
          newObjects.push({...o, id:uid(), _clippedPixels: pixels});
        }
      }
    }
    objects = newObjects;
    selectedIds.clear();
    lastClipRect = {xmin,ymin,xmax,ymax,algo};
    redraw();
  }

  /* ═══════════════════════════════════════════════════
     SELEÇÃO
     ═══════════════════════════════════════════════════ */
  function selectInRect(x0,y0,x1,y1) {
    const selRect={xmin:Math.min(x0,x1),ymin:Math.min(y0,y1),
                   xmax:Math.max(x0,x1),ymax:Math.max(y0,y1)};
    selectedIds.clear();
    for (const o of objects) {
      const b=bbox(o);
      if (b && rectsIntersect(b,selRect)) selectedIds.add(o.id);
    }
    redraw();
  }

  /* ═══════════════════════════════════════════════════
     INÍCIO DE COLETA DE CURVA
     ═══════════════════════════════════════════════════ */
  function startCurveCollection(type) {
    curveType   = type;
    curveNeeded = 4;
    curvePoints = [];
    updateHint();
  }

  function cancelCurveCollection() {
    curveType   = null;
    curvePoints = [];
    curveNeeded = 0;
    updateHint();
    redraw();
  }

  function addCurvePoint(p) {
    curvePoints.push({ x: p.x, y: p.y });
    if (curvePoints.length === curveNeeded) {
      // Finalizou — cria o objeto
      pushHistory();
      objects.push({
        id:   uid(),
        type: curveType,
        pts:  [...curvePoints],
      });
      cancelCurveCollection();
      setActiveToolButtons();
      redraw();
    } else {
      redraw();
    }
  }

  /* ═══════════════════════════════════════════════════
     HINT DINÂMICO
     ═══════════════════════════════════════════════════ */
  function updateHint() {
    const el = document.querySelector(".hint");
    if (!el) return;
    if (curveType) {
      const n = curvePoints.length;
      const nms = curveType === "hermite"
        ? ["início","fim","alça tangente ini","alça tangente fim"]
        : ["p0","p1","p2","p3"];
      el.textContent = `Clique para definir ${nms[n]} (${n+1}/4)`;
    } else if (tool) {
      el.textContent = "Clique e arraste para desenhar";
    } else {
      el.textContent = "Escolha uma ferramenta para desenhar";
    }
  }

  /* ═══════════════════════════════════════════════════
     EVENTOS DO CANVAS
     ═══════════════════════════════════════════════════ */
  canvas.addEventListener("mousedown", e => {
    if (e.button !== 0) return;
    const p = canvasPos(e);

    // Coleta de pontos para curvas paramétricas
    if (curveType) {
      addCurvePoint(p);
      return;
    }
    if (!tool) return;

    if (tool === "dda" || tool === "bresenham") {
      drag = {kind:"line", x0:p.x,y0:p.y,x1:p.x,y1:p.y, preview:true};
    } else if (tool === "circunferencia") {
      drag = {kind:"circle", x0:p.x,y0:p.y,x1:p.x,y1:p.y, preview:true};
    } else if (tool === "recorte-cs" || tool === "recorte-lb") {
      drag = {kind:"clip", x0:p.x,y0:p.y,x1:p.x,y1:p.y,
              algo: tool==="recorte-cs"?"cs":"lb", preview:true};
    } else if (tool === "select") {
      drag = {kind:"select", x0:p.x,y0:p.y,x1:p.x,y1:p.y, preview:true};
    }
  });

  window.addEventListener("mousemove", e => {
    const p = canvasPos(e);
    mousePos = p;
    if (drag && drag.preview) {
      drag.x1 = p.x; drag.y1 = p.y;
    }
    redraw();
  });

  window.addEventListener("mouseup", e => {
    if (!drag) return;
    const p = canvasPos(e);
    if (drag.kind === "line") {
      drag.x1=p.x; drag.y1=p.y;
      if (Math.hypot(drag.x1-drag.x0, drag.y1-drag.y0) > 2) {
        pushHistory();
        objects.push({id:uid(), type:"line",
          x1:drag.x0,y1:drag.y0,x2:drag.x1,y2:drag.y1,
          algo: tool==="dda"?"dda":"bresenham"});
      }
    } else if (drag.kind === "circle") {
      drag.x1=p.x; drag.y1=p.y;
      const r = Math.hypot(drag.x1-drag.x0, drag.y1-drag.y0);
      if (r > 2) {
        pushHistory();
        objects.push({id:uid(), type:"ellipse", cx:drag.x0,cy:drag.y0, rx:r,ry:r});
      }
    } else if (drag.kind === "clip") {
      drag.x1=p.x; drag.y1=p.y;
      performClip(drag.algo, drag.x0,drag.y0, drag.x1,drag.y1);
    } else if (drag.kind === "select") {
      drag.x1=p.x; drag.y1=p.y;
      selectInRect(drag.x0,drag.y0, drag.x1,drag.y1);
    }
    drag = null;
    redraw();
  });

  /* ESC cancela coleta de curva */
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") { cancelCurveCollection(); tool=null; setActiveToolButtons(); return; }
    if (e.target && (e.target.tagName==="INPUT"||e.target.tagName==="TEXTAREA")) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key==="z" && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (mod && (e.key==="y" || (e.key==="z"&&e.shiftKey))) { e.preventDefault(); redo(); }
  });

  /* ═══════════════════════════════════════════════════
     BOTÕES DE FERRAMENTAS
     ═══════════════════════════════════════════════════ */
  function setActiveToolButtons() {
    document.querySelectorAll(".tool-btn[data-tool]").forEach(btn => {
      const isCurveTool = btn.dataset.tool === curveType;
      const isNormalTool = tool && btn.dataset.tool === tool && !curveType;
      btn.classList.toggle("active", isCurveTool || isNormalTool);
    });
  }

  function updateCanvasCursor() {
    canvas.style.cursor = (tool || curveType) ? "crosshair" : "default";
  }

  document.querySelectorAll(".tool-btn[data-tool]").forEach(btn => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.tool;
      const isCurve = next === "hermite" || next === "interpolada";
      const isClip  = next === "recorte-cs" || next === "recorte-lb";

      // Cancela coleta anterior se havia
      if (curveType) cancelCurveCollection();

      if (isCurve) {
        // Toggle curva
        if (curveType === next) {
          cancelCurveCollection();
          tool = null;
        } else {
          tool = null;
          startCurveCollection(next);
        }
      } else {
        // Ferramentas normais
        if (tool === next) {
          if (isClip) lastClipRect = null;
          tool = null;
        } else {
          tool = next;
        }
      }
      setActiveToolButtons();
      updateCanvasCursor();
      updateHint();
      redraw();
    });
  });

  /* ═══════════════════════════════════════════════════
     BOTÕES LIMPAR / UNDO / REDO
     ═══════════════════════════════════════════════════ */
  document.getElementById("btn-clear").addEventListener("click", () => {
    pushHistory();
    objects=[]; selectedIds.clear(); lastClipRect=null;
    cancelCurveCollection();
    redraw(); updateUndoBtns();
  });
  document.getElementById("btn-undo").addEventListener("click", undo);
  document.getElementById("btn-redo").addEventListener("click", redo);

  /* ═══════════════════════════════════════════════════
     TRANSFORMAÇÕES — SIDEBAR (TP1 mantido)
     ═══════════════════════════════════════════════════ */
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function commitTrans() {
    for (const k of ["dx","dy"]) {
      const inp=document.getElementById("input-"+k);
      let v=parseInt(inp.value,10); if(isNaN(v))v=0;
      v=clamp(v,-200,200); inp.value=String(v);
      document.getElementById("val-"+k).textContent=String(v);
    }
  }
  function commitRot() {
    const inp=document.getElementById("input-rot");
    let v=parseInt(inp.value,10); if(isNaN(v))v=0;
    v=clamp(v,-180,180); inp.value=String(v);
    document.getElementById("val-rot").textContent=String(v);
  }
  function commitScale() {
    for (const k of ["sx","sy"]) {
      const inp=document.getElementById("input-"+k);
      let v=parseFloat(String(inp.value).replace(",",".")); if(isNaN(v))v=1;
      v=clamp(v,0.05,3); inp.value=v.toFixed(2);
      document.getElementById("val-"+k).textContent=v.toFixed(2);
    }
  }

  function bindEnter(id, fn) {
    document.getElementById(id).addEventListener("keydown", e=>{
      if(e.key==="Enter"){e.preventDefault();fn();e.target.blur();}
    });
  }
  bindEnter("input-dx",commitTrans); bindEnter("input-dy",commitTrans);
  bindEnter("input-rot",commitRot);
  bindEnter("input-sx",commitScale); bindEnter("input-sy",commitScale);

  document.getElementById("apply-trans").addEventListener("click",()=>{
    commitTrans();
    const dx=+document.getElementById("input-dx").value;
    const dy=+document.getElementById("input-dy").value;
    if(!selectedIds.size)return; pushHistory();
    applyTransform("translate",{dx,dy});
  });
  document.getElementById("apply-rot").addEventListener("click",()=>{
    commitRot();
    const deg=+document.getElementById("input-rot").value;
    if(!selectedIds.size)return; pushHistory();
    applyTransform("rotate",{rad:deg*Math.PI/180});
  });
  document.getElementById("apply-scale").addEventListener("click",()=>{
    commitScale();
    const sx=+String(document.getElementById("input-sx").value).replace(",",".");
    const sy=+String(document.getElementById("input-sy").value).replace(",",".");
    if(!selectedIds.size)return; pushHistory();
    applyTransform("scale",{sx,sy});
  });
  document.getElementById("refl-x").addEventListener("click",()=>{
    if(!selectedIds.size)return; pushHistory(); applyTransform("reflectX",{});
  });
  document.getElementById("refl-y").addEventListener("click",()=>{
    if(!selectedIds.size)return; pushHistory(); applyTransform("reflectY",{});
  });
  document.getElementById("refl-xy").addEventListener("click",()=>{
    if(!selectedIds.size)return; pushHistory(); applyTransform("reflectXY",{});
  });

  /* ═══════════════════════════════════════════════════
     INICIALIZAÇÃO
     ═══════════════════════════════════════════════════ */
  window.addEventListener("resize", resizeCanvasToDisplaySize);
  setActiveToolButtons();
  updateCanvasCursor();
  commitTrans(); commitRot(); commitScale();
  updateUndoBtns();
  resizeCanvasToDisplaySize();
  redraw();
})();
