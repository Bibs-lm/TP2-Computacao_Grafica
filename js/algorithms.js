/**
 * Algoritmos — Computação Gráfica TP2
 * =====================================
 * TP1 (mantidos): DDA, Bresenham (reta), Bresenham (circunferência),
 *                 Ponto Médio (elipse), Cohen–Sutherland, Liang–Barsky
 *
 * TP2 (novos):
 *   Curva 1 — Hermite Cúbica  (slides CG_13, slides 21-24)
 *   Curva 2 — Interpolada Cúbica via matriz M_I  (slides CG_13, slides 12-16)
 *
 * Referência principal:
 *   Angel, E. "Interactive Computer Graphics", 5ª ed. Addison-Wesley, 2008.
 *   Caps. 10-11 — Curves and Surfaces. (base dos slides da disciplina)
 *
 * Autora: Gabriela Lacerda
 */

/* ═══════════════════════════════════════════════════════════════
   PARTE 1 — ALGORITMOS DO TP1 (sem alterações)
   ═══════════════════════════════════════════════════════════════ */

/**
 * DDA (Digital Differential Analyzer)
 * Calcula incrementos fracionários xInc = dx/steps e yInc = dy/steps
 * e arredonda a cada passo para o pixel mais próximo.
 */
function ddaLine(x0, y0, x1, y1) {
  const pixels = [];
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
  const xInc = dx / steps, yInc = dy / steps;
  let x = x0, y = y0;
  for (let i = 0; i <= steps; i++) {
    pixels.push({ x: Math.round(x), y: Math.round(y) });
    x += xInc; y += yInc;
  }
  return pixels;
}

/**
 * Bresenham — Reta
 * Usa apenas aritmética inteira; a variável `err` acumula o desvio
 * da reta real e decide qual pixel escolher a cada passo.
 */
function bresenhamLine(x0, y0, x1, y1) {
  const pixels = [];
  x0 = Math.round(x0); y0 = Math.round(y0);
  x1 = Math.round(x1); y1 = Math.round(y1);
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  while (true) {
    pixels.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 <  dx) { err += dx; y += sy; }
  }
  return pixels;
}

/**
 * Bresenham — Circunferência
 * Explora simetria de 8 octantes a partir de (0, r).
 * Parâmetro de decisão: d = 3 - 2r.
 */
function bresenhamCircle(cx, cy, r) {
  const pixels = [];
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(Math.abs(r));
  if (r <= 0) { pixels.push({ x: cx, y: cy }); return pixels; }
  let x = 0, y = r, d = 3 - 2 * r;
  const oct = () => {
    const p = (px, py) => pixels.push({ x: px, y: py });
    p(cx+x,cy+y); p(cx-x,cy+y); p(cx+x,cy-y); p(cx-x,cy-y);
    p(cx+y,cy+x); p(cx-y,cy+x); p(cx+y,cy-x); p(cx-y,cy-x);
  };
  oct();
  while (x < y) {
    if (d < 0) d += 4*x+6; else { d += 4*(x-y)+10; y--; }
    x++; oct();
  }
  return pixels;
}

/**
 * Ponto Médio — Elipse
 * Generaliza Bresenham para dois raios; processa duas regiões
 * onde a dominância do gradiente inverte.
 */
function midpointEllipse(cx, cy, rx, ry) {
  const pixels = [];
  cx = Math.round(cx); cy = Math.round(cy);
  rx = Math.round(Math.abs(rx)); ry = Math.round(Math.abs(ry));
  if (rx <= 0 || ry <= 0) { pixels.push({ x: cx, y: cy }); return pixels; }
  let x = 0, y = ry;
  const rx2 = rx*rx, ry2 = ry*ry, tRx2 = 2*rx2, tRy2 = 2*ry2;
  let px = 0, py = tRx2 * y;
  const p4 = (xi, yi) => {
    pixels.push({x:cx+xi,y:cy+yi}); pixels.push({x:cx-xi,y:cy+yi});
    pixels.push({x:cx+xi,y:cy-yi}); pixels.push({x:cx-xi,y:cy-yi});
  };
  let p = ry2 - rx2*ry + 0.25*rx2;
  while (px < py) {
    p4(x, y); x++; px += tRy2;
    if (p < 0) p += ry2+px; else { y--; py -= tRx2; p += ry2+px-py; }
  }
  p = ry2*(x+0.5)*(x+0.5) + rx2*(y-1)*(y-1) - rx2*ry2;
  while (y >= 0) {
    p4(x, y); y--; py -= tRx2;
    if (p > 0) p += rx2-py; else { x++; px += tRy2; p += rx2-py+px; }
  }
  return pixels;
}

/* Recorte ─────────────────────────────────────────────────────── */
const INSIDE = 0, LEFT = 1, RIGHT = 2, BOTTOM = 4, TOP = 8;
function computeOutCode(x, y, xmin, ymin, xmax, ymax) {
  let c = INSIDE;
  if (x < xmin) c |= LEFT;  else if (x > xmax) c |= RIGHT;
  if (y < ymin) c |= TOP;   else if (y > ymax) c |= BOTTOM;
  return c;
}
function cohenSutherlandClip(x0, y0, x1, y1, xmin, ymin, xmax, ymax) {
  let oc0 = computeOutCode(x0,y0,xmin,ymin,xmax,ymax);
  let oc1 = computeOutCode(x1,y1,xmin,ymin,xmax,ymax);
  let accept = false;
  while (true) {
    if (!(oc0|oc1)) { accept=true; break; }
    if (oc0&oc1) break;
    const out = oc0||oc1; let x=0, y=0;
    if      (out&TOP)    { x=x0+(x1-x0)*(ymin-y0)/(y1-y0); y=ymin; }
    else if (out&BOTTOM) { x=x0+(x1-x0)*(ymax-y0)/(y1-y0); y=ymax; }
    else if (out&RIGHT)  { y=y0+(y1-y0)*(xmax-x0)/(x1-x0); x=xmax; }
    else if (out&LEFT)   { y=y0+(y1-y0)*(xmin-x0)/(x1-x0); x=xmin; }
    if (out===oc0) { x0=x; y0=y; oc0=computeOutCode(x0,y0,xmin,ymin,xmax,ymax); }
    else           { x1=x; y1=y; oc1=computeOutCode(x1,y1,xmin,ymin,xmax,ymax); }
  }
  return accept ? {ok:true,x0,y0,x1,y1} : {ok:false};
}
function liangBarskyClip(x0, y0, x1, y1, xmin, ymin, xmax, ymax) {
  const dx=x1-x0, dy=y1-y0; let u1=0, u2=1;
  const p=[-dx,dx,-dy,dy], q=[x0-xmin,xmax-x0,y0-ymin,ymax-y0];
  for (let i=0;i<4;i++) {
    if (p[i]===0) { if (q[i]<0) return {ok:false}; continue; }
    const r=q[i]/p[i];
    if (p[i]<0) { if(r>u2) return{ok:false}; if(r>u1) u1=r; }
    else        { if(r<u1) return{ok:false}; if(r<u2) u2=r; }
  }
  if (u1>u2) return {ok:false};
  return {ok:true, x0:x0+u1*dx, y0:y0+u1*dy, x1:x0+u2*dx, y1:y0+u2*dy};
}


/* ═══════════════════════════════════════════════════════════════
   PARTE 2 — CURVAS PARAMÉTRICAS DO TP2
   ═══════════════════════════════════════════════════════════════

   Referência dos slides:
     CG_13_Curvas  — Forma de Hermite (slides 21-24)
                   — Curva Interpolada Cúbica (slides 12-16)
     CG_14_Curvas2 — B-Spline (referência complementar)

   Livro base:
     Angel, E. "Interactive Computer Graphics", 5ª ed.
     Addison-Wesley, 2008. Caps. 10-11.
   ═══════════════════════════════════════════════════════════════ */


/* ───────────────────────────────────────────────────────────────
   CURVA 1 — HERMITE CÚBICA
   Slides CG_13, páginas 21-24
   ───────────────────────────────────────────────────────────────

   MODELO MATEMÁTICO
   -----------------
   A curva de Hermite cúbica é definida por QUATRO condições:
     • p(0)  = p0   → ponto inicial
     • p(1)  = p3   → ponto final
     • p'(0) = dp0  → tangente no início
     • p'(1) = dp1  → tangente no fim

   Representando p(u) = c0 + c1·u + c2·u² + c3·u³, aplicamos
   as condições nos extremos u=0 e u=1 e nas derivadas:

       p(0)  = c0                    = p0
       p(1)  = c0 + c1 + c2 + c3    = p3
       p'(0) = c1                   = dp0
       p'(1) = c1 + 2c2 + 3c3      = dp1

   Resolvendo o sistema obtemos a MATRIZ DE HERMITE M_H:

       ┌ c0 ┐          ┌  1  0  0  0 ┐   ┌ p0  ┐
       │ c1 │ = M_H ·  │  0  0  1  0 │ · │ p3  │
       │ c2 │          │ -3  3 -2 -1 │   │ dp0 │
       └ c3 ┘          └  2 -2  1  1 ┘   └ dp1 ┘

   Portanto: p(u) = u^T · M_H · q,  onde q = [p0, p3, dp0, dp1]^T

   Expandindo as FUNÇÕES DE MISTURA (blending functions) b(u):
       b0(u) =  2u³ - 3u² + 1     (vale 1 em u=0, 0 em u=1)
       b1(u) = -2u³ + 3u²         (vale 0 em u=0, 1 em u=1)
       b2(u) =   u³ - 2u² + u     (derivada 1 em u=0, 0 em u=1)
       b3(u) =   u³ -  u²         (derivada 0 em u=0, 1 em u=1)

   Logo:
       p(u) = b0(u)·p0 + b1(u)·p3 + b2(u)·dp0 + b3(u)·dp1

   COMO USAMOS NO TP2
   -------------------
   O usuário clica 4 pontos:
     [0] = ponto inicial  p0
     [1] = ponto final    p3
     [2] = alça de tangente inicial  → dp0 = (pts[2] - pts[0]) * 3
     [3] = alça de tangente final    → dp1 = (pts[3] - pts[1]) * 3

   Esse mapeamento é fiel ao slide 26 de CG_13: "p'(0) ≈ 3(p1-p0)".

   REFINAMENTO
   -----------
   Estimamos o número de passos pelo comprimento do segmento p0→p3
   mais os módulos das tangentes (que indicam "tensão" da curva),
   garantindo densidade de pixel adequada para qualquer escala.

   @param {Array<{x,y}>} pts  4 pontos: [p0, p3, tangIni, tangFim]
   @returns {Array<{x,y}>} pixels rasterizados
*/
function hermiteCubic(pts) {
  if (pts.length < 4) return [];

  const p0  = pts[0];   // ponto inicial
  const p3  = pts[1];   // ponto final
  const th0 = pts[2];   // "alça" que define tangente inicial
  const th1 = pts[3];   // "alça" que define tangente final

  // Vetores tangentes: dp0 = 3*(th0 - p0),  dp1 = 3*(th1 - p3)
  // Fator 3 vem da aproximação de Bézier usada nos slides (slide 26-27 CG_13)
  const dp0x = 3 * (th0.x - p0.x),  dp0y = 3 * (th0.y - p0.y);
  const dp1x = 3 * (th1.x - p3.x),  dp1y = 3 * (th1.y - p3.y);

  // Número de passos: comprimento da diagonal + magnitude das tangentes
  const chord = Math.hypot(p3.x - p0.x, p3.y - p0.y);
  const tang  = Math.hypot(dp0x, dp0y) + Math.hypot(dp1x, dp1y);
  const steps = Math.max(32, Math.ceil((chord + tang * 0.3) / 2));

  const pixels = [];
  let prevX = null, prevY = null;

  for (let i = 0; i <= steps; i++) {
    const u  = i / steps;
    const u2 = u * u;
    const u3 = u2 * u;

    // Funções de mistura de Hermite (slide 24 de CG_13)
    const b0 =  2*u3 - 3*u2 + 1;   // p0  : vale 1 em u=0, 0 em u=1
    const b1 = -2*u3 + 3*u2;        // p3  : vale 0 em u=0, 1 em u=1
    const b2 =    u3 - 2*u2 + u;    // dp0 : derivada 1 em u=0
    const b3 =    u3 -   u2;        // dp1 : derivada 1 em u=1

    const qx = b0*p0.x + b1*p3.x + b2*dp0x + b3*dp1x;
    const qy = b0*p0.y + b1*p3.y + b2*dp0y + b3*dp1y;

    const rx = Math.round(qx), ry = Math.round(qy);

    if (prevX !== null) {
      const seg = bresenhamLine(prevX, prevY, rx, ry);
      for (const p of seg) pixels.push(p);
    } else {
      pixels.push({ x: rx, y: ry });
    }
    prevX = rx; prevY = ry;
  }
  return pixels;
}


/* ───────────────────────────────────────────────────────────────
   CURVA 2 — INTERPOLADA CÚBICA (matriz M_I)
   Slides CG_13, páginas 12-16
   ───────────────────────────────────────────────────────────────

   MODELO MATEMÁTICO
   -----------------
   A curva interpolada cúbica PASSA pelos 4 pontos de controle
   p0, p1, p2, p3, avaliados em u = 0, 1/3, 2/3, 1 respectivamente.

   Impondo essas 4 condições em p(u) = c0 + c1·u + c2·u² + c3·u³:

       p0 = p(0)   = c0
       p1 = p(1/3) = c0 + c1/3 + c2/9  + c3/27
       p2 = p(2/3) = c0 + 2c1/3+ 4c2/9 + 8c3/27
       p3 = p(1)   = c0 + c1   + c2    + c3

   Em forma matricial:  p = A · c  →  c = A⁻¹ · p = M_I · p

   A MATRIZ DE INTERPOLAÇÃO M_I (slide 14 de CG_13):

           ┌  1     0     0     0   ┐
           │ -5.5   9    -4.5   1   │
   M_I  =  │  9   -22.5  18   -4.5 │
           └ -4.5  13.5 -13.5   4.5 ┘

   Portanto: p(u) = u^T · M_I · p  (forma matricial dos slides)

   Expandindo as FUNÇÕES DE MISTURA b_i(u) (slide 16 de CG_13):
       b0(u) = -4.5(u - 1/3)(u - 2/3)(u - 1)
       b1(u) = 13.5u(u - 2/3)(u - 1)
       b2(u) = -13.5u(u - 1/3)(u - 1)
       b3(u) = 4.5u(u - 1/3)(u - 2/3)

   Logo:
       p(u) = b0(u)·p0 + b1(u)·p1 + b2(u)·p2 + b3(u)·p3

   DIFERENÇA EM RELAÇÃO À HERMITE E BÉZIER
   -----------------------------------------
   • A curva PASSA por todos os 4 pontos (interpolação verdadeira),
     diferentemente de Bézier (passa só nos extremos) e Hermite
     (precisa de vetores tangentes explícitos).
   • Desvantagem: as funções de mistura não são suaves fora de [0,1]
     → oscilações de Runge possíveis com muitos segmentos.
     (Isso é explicitamente comentado nos slides, slide 17 de CG_13.)

   REFINAMENTO
   -----------
   Mesmo critério adaptativo das outras curvas: comprimento da
   poligonal de controle dividido por 2, com mínimo de 32 passos.
   Entre pares de pontos consecutivos usamos Bresenham para
   garantir rasterização sem buracos.

   @param {Array<{x,y}>} pts  Exatamente 4 pontos que a curva interpola
   @returns {Array<{x,y}>} pixels rasterizados
*/
function interpolatedCubic(pts) {
  if (pts.length < 4) return [];

  const [p0, p1, p2, p3] = pts;

  // Número adaptativo de passos baseado no comprimento da poligonal
  const chord =
    Math.hypot(p1.x-p0.x, p1.y-p0.y) +
    Math.hypot(p2.x-p1.x, p2.y-p1.y) +
    Math.hypot(p3.x-p2.x, p3.y-p2.y);
  const steps = Math.max(32, Math.ceil(chord / 2));

  const pixels = [];
  let prevX = null, prevY = null;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;

    // Funções de mistura b_i(u) — slide 16 de CG_13
    // b0(u) = -4.5*(u - 1/3)*(u - 2/3)*(u - 1)
    // b1(u) =  13.5*u*(u - 2/3)*(u - 1)
    // b2(u) = -13.5*u*(u - 1/3)*(u - 1)
    // b3(u) =   4.5*u*(u - 1/3)*(u - 2/3)
    const b0 = -4.5  * (u - 1/3) * (u - 2/3) * (u - 1);
    const b1 =  13.5 *  u        * (u - 2/3) * (u - 1);
    const b2 = -13.5 *  u        * (u - 1/3) * (u - 1);
    const b3 =   4.5 *  u        * (u - 1/3) * (u - 2/3);

    const qx = b0*p0.x + b1*p1.x + b2*p2.x + b3*p3.x;
    const qy = b0*p0.y + b1*p1.y + b2*p2.y + b3*p3.y;

    const rx = Math.round(qx), ry = Math.round(qy);

    if (prevX !== null) {
      const seg = bresenhamLine(prevX, prevY, rx, ry);
      for (const p of seg) pixels.push(p);
    } else {
      pixels.push({ x: rx, y: ry });
    }
    prevX = rx; prevY = ry;
  }
  return pixels;
}
