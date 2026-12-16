import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Apple,
  Atom,
  BarChart3,
  Globe,
  Hand,
  Lightbulb,
  Magnet,
  Orbit,
  Radio,
  Sparkles,
  Zap,
} from 'lucide-react';
import { ForceId, FundamentalForceInfo, Language } from '../types/physics';
import { FUNDAMENTAL_FORCES, getText } from '../data/translations';
import { ProgressiveSlider } from './ProgressiveSlider';
import {
  drawScientificGrid,
  drawVectorArrow,
  roundRectPath,
  setupHiDPICanvas,
} from '../utils/canvasHelpers';

interface Module2ForcesProps {
  lang: Language;
  resetSignal: number;
}

function formatScaleLabel(exp: number, lang: Language): { power: string; name: string } {
  const rounded = Math.round(exp * 10) / 10;
  const expStr = Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
  if (exp < -16) {
    return {
      power: `10^(${expStr}) m`,
      name: lang === 'bn' ? 'অতি-ক্ষুদ্র কণা স্কেল (দুর্বল নিউক্লীয়)' : 'Sub-Nuclear Scale (Weak Force)',
    };
  }
  if (exp < -12.5) {
    return {
      power: `10^(${expStr}) m`,
      name: lang === 'bn' ? 'পরমাণুর কেন্দ্র / নিউক্লিয়াস (সবল নিউক্লীয়)' : 'Atomic Nucleus (Strong Force)',
    };
  }
  if (exp < -2) {
    return {
      power: `10^(${expStr}) m`,
      name: lang === 'bn' ? 'পরমাণু ও চুম্বক স্কেল (তড়িৎচৌম্বক)' : 'Atomic & Charge Scale (Electromagnetic)',
    };
  }
  return {
    power: `10^(${expStr}) m`,
    name: lang === 'bn' ? 'পৃথিবী ও সৌরজগৎ স্কেল (মহাকর্ষ)' : 'Earth & Solar System Scale (Gravity)',
  };
}

function getDominantForceForScale(exp: number): Exclude<ForceId, 'all'> {
  if (exp < -16) return 'weak';
  if (exp < -12.5) return 'strong';
  if (exp < -2) return 'electromagnetic';
  return 'gravitational';
}

export const Module2Forces: React.FC<Module2ForcesProps> = ({
  lang,
  resetSignal,
}) => {
  const t = getText(lang);

  // Default to 'all' so kids immediately see all 4 forces side-by-side in an easy storyboard!
  const [focusedForce, setFocusedForce] = useState<ForceId>('all');
  const [logScale, setLogScale] = useState<number>(-15);
  const [showStrengthChart, setShowStrengthChart] = useState<boolean>(true);
  const [emSameCharge, setEmSameCharge] = useState<boolean>(false); // false = opposite (+ & - attract), true = same (+ & + repel)
  const [betaDecayRunning, setBetaDecayRunning] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Store 2x2 storyboard hitboxes for direct canvas clicks
  const cardBoxesRef = useRef<
    { id: Exclude<ForceId, 'all'>; x: number; y: number; w: number; h: number }[]
  >([]);

  const animRef = useRef({
    time: 0,
    // Strong force pull-apart demo state
    strongPullT: 0, // >0 while straining and snapping back
    // Electromagnetic charge separation distance
    emDist: 66,
    // Weak force beta decay demo state
    betaActive: false,
    betaT: 0,
    betaConverted: false,
    // Gravity falling apple state
    appleY: 0,
    appleVy: 0,
    appleDropping: false,
    appleBounce: 0,
  });

  useEffect(() => {
    setFocusedForce('all');
    setLogScale(-15);
    setShowStrengthChart(true);
    setEmSameCharge(false);
    setBetaDecayRunning(false);
    const a = animRef.current;
    a.strongPullT = 0;
    a.emDist = 66;
    a.betaActive = false;
    a.betaT = 0;
    a.betaConverted = false;
    a.appleY = 0;
    a.appleVy = 0;
    a.appleDropping = false;
    a.appleBounce = 0;
  }, [resetSignal]);

  const handleSelectForce = useCallback((id: ForceId) => {
    setFocusedForce(id);
    if (id !== 'all') {
      const info = FUNDAMENTAL_FORCES.find((f) => f.id === id);
      if (info) {
        setLogScale(info.targetLogScale);
      }
    }
  }, []);

  const handleScaleChange = useCallback((val: number) => {
    setLogScale(val);
    const dom = getDominantForceForScale(val);
    setFocusedForce(dom);
  }, []);

  // Hands-on Interactive Demo Triggers
  const triggerPullProtons = useCallback(() => {
    setFocusedForce('strong');
    setLogScale(-15);
    animRef.current.strongPullT = 0.001;
  }, []);

  const toggleEmCharges = useCallback(() => {
    setFocusedForce('electromagnetic');
    setLogScale(-10);
    setEmSameCharge((prev) => !prev);
  }, []);

  const triggerBetaDecay = useCallback(() => {
    setFocusedForce('weak');
    setLogScale(-17.5);
    animRef.current.betaActive = true;
    animRef.current.betaT = 0;
    animRef.current.betaConverted = false;
    setBetaDecayRunning(true);
  }, []);

  const triggerDropApple = useCallback(() => {
    setFocusedForce('gravitational');
    setLogScale(11);
    animRef.current.appleY = 0;
    animRef.current.appleVy = 0;
    animRef.current.appleDropping = true;
    animRef.current.appleBounce = 0;
  }, []);

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (focusedForce === 'all') {
        for (const box of cardBoxesRef.current) {
          if (mx >= box.x && mx <= box.x + box.w && my >= box.y && my <= box.y + box.h) {
            handleSelectForce(box.id);
            return;
          }
        }
      } else if (focusedForce === 'strong') {
        triggerPullProtons();
      } else if (focusedForce === 'electromagnetic') {
        toggleEmCharges();
      } else if (focusedForce === 'weak') {
        triggerBetaDecay();
      } else if (focusedForce === 'gravitational') {
        triggerDropApple();
      }
    },
    [
      focusedForce,
      handleSelectForce,
      triggerPullProtons,
      toggleEmCharges,
      triggerBetaDecay,
      triggerDropApple,
    ]
  );

  const stateRef = useRef({
    focusedForce,
    logScale,
    showStrengthChart,
    emSameCharge,
    lang,
  });
  stateRef.current = { focusedForce, logScale, showStrengthChart, emSameCharge, lang };

  // Main 60 FPS Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let rafId = 0;
    let lastTime = performance.now();

    const nucleons = [
      { ox: 0, oy: 0, isProton: true },
      { ox: 34, oy: -20, isProton: false },
      { ox: -34, oy: -18, isProton: false },
      { ox: 28, oy: 28, isProton: true },
      { ox: -28, oy: 26, isProton: true },
      { ox: 0, oy: -42, isProton: true },
      { ox: 0, oy: 42, isProton: false },
    ];

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.04);
      lastTime = now;

      const rect = container.getBoundingClientRect();
      const w = Math.max(340, rect.width);
      const h = Math.max(460, rect.height);
      const ctx = setupHiDPICanvas(canvas, w, h);
      if (!ctx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const a = animRef.current;
      a.time += dt;

      const {
        focusedForce: fFocus,
        logScale: curScale,
        showStrengthChart: showChart,
        emSameCharge: sameChg,
        lang: curLang,
      } = stateRef.current;

      // Update Interactive Sub-Animations
      if (a.strongPullT > 0) {
        a.strongPullT += dt;
        if (a.strongPullT > 2.4) a.strongPullT = 0;
      }

      const targetEmDist = sameChg ? 116 : 54;
      a.emDist += (targetEmDist - a.emDist) * Math.min(1, dt * 6.5);

      if (a.betaActive) {
        a.betaT += dt;
        if (a.betaT >= 0.9) a.betaConverted = true;
        if (a.betaT > 4.6) {
          a.betaActive = false;
          a.betaT = 0;
          a.betaConverted = false;
          setBetaDecayRunning(false);
        }
      }

      if (a.appleDropping) {
        a.appleVy += 390 * dt;
        a.appleY += a.appleVy * dt;
        if (a.appleY >= 74) {
          a.appleY = 74;
          if (Math.abs(a.appleVy) > 50) {
            a.appleVy = -a.appleVy * 0.34;
            a.appleBounce = 1;
          } else {
            a.appleVy = 0;
            a.appleDropping = false;
          }
        }
      }
      a.appleBounce = Math.max(0, a.appleBounce - dt * 2.2);

      // Clean High-Contrast Light Blue Scientific Backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#f8fcff');
      bgGrad.addColorStop(1, '#eef7ff');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);
      drawScientificGrid(ctx, w, h, 36, 'rgba(2, 132, 199, 0.065)');

      const chartH = showChart ? 116 : 0;
      const stageTop = 62;
      const stageBottom = showChart ? h - chartH - 18 : h - 16;
      const stageH = Math.max(220, stageBottom - stageTop);
      const captionY = stageBottom - 16;
      const cx = w * 0.5;
      const cy = Math.round(stageTop + (stageH - 38) * 0.5);

      const drawStageCaption = (text: string, textColor: string, borderColor: string) => {
        ctx.save();
        ctx.font = '700 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const textW = Math.min(w - 36, ctx.measureText(text).width + 26);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        roundRectPath(ctx, cx - textW / 2, captionY - 14, textW, 28, 10);
        ctx.fill();
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = textColor;
        ctx.fillText(text, cx, captionY + 0.5, w - 48);
        ctx.restore();
      };

      // ================================================================
      // VIEW 0: ALL 4 FORCES EASY 2×2 LIVE STORYBOARD (Kid-Friendly!)
      // ================================================================
      if (fFocus === 'all') {
        const padX = 18;
        const gap = 14;
        const gridW = w - padX * 2;
        const gridH = Math.min(stageH - 12, 370);
        const startY = Math.round(stageTop + (stageH - gridH) * 0.5);
        const cardW = (gridW - gap) / 2;
        const cardH = (gridH - gap) / 2;

        const boxes: {
          id: Exclude<ForceId, 'all'>;
          x: number;
          y: number;
          w: number;
          h: number;
        }[] = [];

        FUNDAMENTAL_FORCES.forEach((force, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const x = padX + col * (cardW + gap);
          const y = startY + row * (cardH + gap);
          boxes.push({ id: force.id, x, y, w: cardW, h: cardH });

          ctx.save();
          // Card background
          ctx.fillStyle = '#ffffff';
          roundRectPath(ctx, x, y, cardW, cardH, 16);
          ctx.fill();
          ctx.strokeStyle = force.accentHex;
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Soft header ribbon inside card
          ctx.fillStyle = `${force.accentHex}14`;
          roundRectPath(ctx, x + 2, y + 2, cardW - 4, 34, 14);
          ctx.fill();

          // Title & Rank
          ctx.fillStyle = '#0f172a';
          ctx.font = '700 13px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            `${idx + 1}. ${curLang === 'bn' ? force.shortBn : force.shortEn}`,
            x + 12,
            y + 19
          );

          ctx.fillStyle = force.accentHex;
          ctx.font = '700 11px "Hind Siliguri", "JetBrains Mono", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(
            curLang === 'bn' ? force.rankLabelBn.split(',')[0] : force.rankLabelEn.split(',')[0],
            x + cardW - 12,
            y + 19
          );

          // Mini-Animation Center
          const mcx = x + cardW * 0.5;
          const mcy = y + 36 + (cardH - 72) * 0.52;

          if (force.id === 'strong') {
            // Mini Nucleus with pulsing emerald glue bonds
            const pts = [
              { dx: -16, dy: -10, p: true },
              { dx: 16, dy: -10, p: false },
              { dx: -12, dy: 14, p: false },
              { dx: 14, dy: 14, p: true },
            ];
            ctx.strokeStyle = '#059669';
            ctx.lineWidth = 3.5;
            for (let i = 0; i < pts.length; i++) {
              for (let j = i + 1; j < pts.length; j++) {
                ctx.beginPath();
                ctx.moveTo(mcx + pts[i].dx, mcy + pts[i].dy);
                ctx.lineTo(mcx + pts[j].dx, mcy + pts[j].dy);
                ctx.stroke();
              }
            }
            pts.forEach((pt, pi) => {
              const jx = Math.sin(a.time * 5 + pi) * 1.8;
              const jy = Math.cos(a.time * 4.5 + pi) * 1.8;
              ctx.fillStyle = pt.p ? '#e11d48' : '#475569';
              ctx.beginPath();
              ctx.arc(mcx + pt.dx + jx, mcy + pt.dy + jy, 11.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.font = '700 10px "JetBrains Mono", sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText(pt.p ? '+' : '0', mcx + pt.dx + jx, mcy + pt.dy + jy + 0.5);
            });
          } else if (force.id === 'electromagnetic') {
            // Two Opposite Charges (+ and -) gently pulling with blue arcs
            const sep = 34 + Math.sin(a.time * 2.6) * 7;
            ctx.strokeStyle = 'rgba(2, 132, 199, 0.5)';
            ctx.lineWidth = 1.6;
            for (let arc = -1; arc <= 1; arc++) {
              ctx.beginPath();
              ctx.moveTo(mcx - sep + 12, mcy);
              ctx.quadraticCurveTo(mcx, mcy + arc * 22, mcx + sep - 12, mcy);
              ctx.stroke();
            }
            // + charge
            ctx.fillStyle = '#e11d48';
            ctx.beginPath();
            ctx.arc(mcx - sep, mcy, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 13px "JetBrains Mono", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('+', mcx - sep, mcy + 0.5);

            // - charge
            ctx.fillStyle = '#0284c7';
            ctx.beginPath();
            ctx.arc(mcx + sep, mcy, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.fillText('−', mcx + sep, mcy + 0.5);
          } else if (force.id === 'weak') {
            // Looping Mini Neutron -> Proton + flying Electron
            const cycle = (a.time * 0.55) % 1;
            const converted = cycle > 0.42;
            const nx = mcx - 24;
            // Aura
            ctx.fillStyle = 'rgba(124, 58, 237, 0.16)';
            ctx.beginPath();
            ctx.arc(nx, mcy, 22 + Math.sin(a.time * 6) * 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = converted ? '#e11d48' : '#475569';
            ctx.beginPath();
            ctx.arc(nx, mcy, 15, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 11px "JetBrains Mono", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(converted ? 'p⁺' : 'n⁰', nx, mcy + 0.5);

            if (converted) {
              const prog = (cycle - 0.42) / 0.58;
              const ex = nx + 18 + prog * 56;
              const ey = mcy - prog * 18;
              drawVectorArrow(ctx, nx + 16, mcy - 2, ex, ey, '#0284c7', 2.2, 7);
              ctx.fillStyle = '#0284c7';
              ctx.beginPath();
              ctx.arc(ex, ey, 7.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.font = '700 8.5px "JetBrains Mono", sans-serif';
              ctx.fillText('e⁻', ex, ey + 0.5);
            }
          } else if (force.id === 'gravitational') {
            // Mini Sun + Orbiting Earth + Golden F_g vector
            ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.ellipse(mcx, mcy, 44, 24, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(mcx, mcy, 14, 0, Math.PI * 2);
            ctx.fill();

            const ang = a.time * 1.4;
            const ex = mcx + Math.cos(ang) * 44;
            const ey = mcy + Math.sin(ang) * 24;
            drawVectorArrow(
              ctx,
              ex,
              ey,
              ex + (mcx - ex) * 0.45,
              ey + (mcy - ey) * 0.45,
              '#d97706',
              2,
              6
            );
            ctx.fillStyle = '#0284c7';
            ctx.beginPath();
            ctx.arc(ex, ey, 7.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Kid-friendly Nickname Subtitle at bottom of card
          ctx.fillStyle = '#334155';
          ctx.font = '600 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            curLang === 'bn' ? force.nicknameBn : force.nicknameEn,
            mcx,
            y + cardH - 16
          );
          ctx.restore();
        });

        cardBoxesRef.current = boxes;
      }

      // ================================================================
      // VIEW 1: STRONG NUCLEAR FORCE ("SUPER-GLUE OF ATOMS")
      // ================================================================
      else if (fFocus === 'strong') {
        // Compute elastic pull-apart offset when student clicks "Try Pulling Protons Apart"
        let pullOffset = 0;
        let snappingBack = false;
        if (a.strongPullT > 0) {
          if (a.strongPullT < 0.85) {
            pullOffset = Math.sin((a.strongPullT / 0.85) * (Math.PI / 2)) * 54;
          } else {
            snappingBack = true;
            const decayT = a.strongPullT - 0.85;
            pullOffset = Math.exp(-decayT * 4.5) * Math.cos(decayT * 18) * 54;
          }
        }

        const jitterAmp = 2.6;
        const pts = nucleons.map((n, idx) => {
          // Pull outer protons outward when tested
          const dirX = idx === 3 ? 1 : idx === 4 ? -1 : idx === 5 ? 0 : 0;
          const dirY = idx === 5 ? -1 : idx === 3 || idx === 4 ? 0.45 : 0;
          const x =
            cx +
            n.ox +
            dirX * pullOffset +
            Math.sin(a.time * 4.2 + idx * 1.7) * jitterAmp;
          const y =
            cy +
            n.oy +
            dirY * pullOffset +
            Math.cos(a.time * 3.9 + idx * 2.1) * jitterAmp;
          return { x, y, isProton: n.isProton };
        });

        ctx.save();
        // Nuclear halo
        const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 118);
        halo.addColorStop(0, 'rgba(5, 150, 105, 0.16)');
        halo.addColorStop(1, 'rgba(5, 150, 105, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, 118, 0, Math.PI * 2);
        ctx.fill();

        // Elastic Emerald "Super-Glue" Springs connecting nucleons
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const dist = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
            if (dist < 118 && (i === 0 || j === 0 || dist < 68)) {
              const tension = Math.min(1, Math.max(0, (dist - 42) / 60));
              ctx.strokeStyle = snappingBack
                ? '#059669'
                : `rgba(5, 150, 105, ${0.5 + tension * 0.5})`;
              ctx.lineWidth = 4 + tension * 3;
              ctx.beginPath();
              ctx.moveTo(pts[i].x, pts[i].y);
              ctx.lineTo(pts[j].x, pts[j].y);
              ctx.stroke();
            }
          }
        }

        // Draw Protons & Neutrons
        pts.forEach((p) => {
          const r = 22;
          const g = ctx.createRadialGradient(p.x - 6, p.y - 6, 3, p.x, p.y, r);
          if (p.isProton) {
            g.addColorStop(0, '#fb7185');
            g.addColorStop(1, '#be123c');
          } else {
            g.addColorStop(0, '#94a3b8');
            g.addColorStop(1, '#334155');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = '700 12px "JetBrains Mono", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.isProton ? 'p⁺' : 'n⁰', p.x, p.y + 0.5);
        });

        // Clear Kid-Friendly Force Arrows
        const pRight = pts[3];
        const pLeft = pts[4];
        drawVectorArrow(
          ctx,
          pRight.x + 24,
          pRight.y + 6,
          pRight.x + 76,
          pRight.y + 18,
          '#e11d48',
          2.6,
          9,
          curLang === 'bn' ? '+ ও + বিকর্ষণ' : '+ & + Push',
          { dx: 24, dy: 18 }
        );
        drawVectorArrow(
          ctx,
          pLeft.x - 86,
          pLeft.y - 16,
          pLeft.x - 26,
          pLeft.y - 4,
          '#059669',
          3.5,
          10,
          curLang === 'bn' ? 'সবল সুপার-গ্লু টান!' : 'Strong Super-Glue!',
          { dx: -24, dy: -20 }
        );

        // Live Action Feedback Banner below nucleus
        const msg =
          a.strongPullT > 0.85
            ? curLang === 'bn'
              ? 'ধপাস! সবল নিউক্লীয় বল প্রোটনগুলোকে আবার জোড়া লাগিয়ে দিল!'
              : 'SNAP! The Strong Force pulled the protons right back together!'
            : a.strongPullT > 0
            ? curLang === 'bn'
              ? 'টান লাগছে... সবুজ সুপার-গ্লু বন্ধন শক্ত হচ্ছে!'
              : 'Stretching... the emerald Super-Glue bands tighten!'
            : curLang === 'bn'
            ? 'ক্লিক করো বা বামের বাটনে চাপ দাও: প্রোটন আলাদা করা যায় কি না দেখো!'
            : 'Click here or use the button: try pulling the protons apart!';

        drawStageCaption(msg, '#065f46', '#a7f3d0');
        ctx.restore();
      }

      // ================================================================
      // VIEW 2: ELECTROMAGNETIC FORCE ("MAGNETS & CHARGES PULL/PUSH")
      // ================================================================
      else if (fFocus === 'electromagnetic') {
        const leftX = cx - a.emDist;
        const rightX = cx + a.emDist;
        const chargeR = 32;

        ctx.save();
        // Animated Electric Field Curves
        const fieldColor = sameChg ? 'rgba(225, 29, 72, 0.42)' : 'rgba(2, 132, 199, 0.48)';
        ctx.strokeStyle = fieldColor;
        ctx.lineWidth = 2;

        if (!sameChg) {
          // Opposite charges (+ & -) -> Smooth attractive loops connecting them!
          [-64, -36, -14, 14, 36, 64].forEach((curveY) => {
            ctx.beginPath();
            ctx.moveTo(leftX + chargeR - 4, cy);
            ctx.quadraticCurveTo(cx, cy + curveY * 1.35, rightX - chargeR + 4, cy);
            ctx.stroke();
          });
        } else {
          // Same charges (+ & +) -> Field lines bend sharply away from center!
          [-1, 1].forEach((side) => {
            const sx = side < 0 ? leftX : rightX;
            [-55, -26, 26, 55].forEach((dy) => {
              ctx.beginPath();
              ctx.moveTo(sx - side * (chargeR - 4), cy + dy * 0.25);
              ctx.quadraticCurveTo(cx + side * 12, cy + dy * 0.9, cx + side * 24, cy + dy * 1.9);
              ctx.stroke();
            });
          });
        }

        // Bold Force Arrows showing Pull vs Push
        if (!sameChg) {
          drawVectorArrow(
            ctx,
            leftX + chargeR + 6,
            cy - 44,
            cx - 8,
            cy - 44,
            '#059669',
            3.4,
            10,
            curLang === 'bn' ? 'আকর্ষণ (কাছে টানে)' : 'Attract (Pull)',
            { dx: 0, dy: -16 }
          );
          drawVectorArrow(
            ctx,
            rightX - chargeR - 6,
            cy - 44,
            cx + 8,
            cy - 44,
            '#059669',
            3.4,
            10
          );
        } else {
          drawVectorArrow(
            ctx,
            leftX - chargeR - 4,
            cy - 44,
            leftX - chargeR - 62,
            cy - 44,
            '#e11d48',
            3.4,
            10,
            curLang === 'bn' ? 'বিকর্ষণ (ঠেলে দেয়)' : 'Repel (Push)',
            { dx: -10, dy: -16 }
          );
          drawVectorArrow(
            ctx,
            rightX + chargeR + 4,
            cy - 44,
            rightX + chargeR + 62,
            cy - 44,
            '#e11d48',
            3.4,
            10,
            curLang === 'bn' ? 'বিকর্ষণ' : 'Repel',
            { dx: 10, dy: -16 }
          );
        }

        // Draw Left Charge (+)
        const gL = ctx.createRadialGradient(leftX - 8, cy - 8, 4, leftX, cy, chargeR);
        gL.addColorStop(0, '#fb7185');
        gL.addColorStop(1, '#be123c');
        ctx.fillStyle = gL;
        ctx.beginPath();
        ctx.arc(leftX, cy, chargeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 24px "JetBrains Mono", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', leftX, cy + 1);

        // Draw Right Charge (− or +)
        const gR = ctx.createRadialGradient(rightX - 8, cy - 8, 4, rightX, cy, chargeR);
        if (sameChg) {
          gR.addColorStop(0, '#fb7185');
          gR.addColorStop(1, '#be123c');
        } else {
          gR.addColorStop(0, '#38bdf8');
          gR.addColorStop(1, '#0369a1');
        }
        ctx.fillStyle = gR;
        ctx.beginPath();
        ctx.arc(rightX, cy, chargeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(sameChg ? '+' : '−', rightX, cy + 1);

        // Friendly Caption below (reserved non-overlapping band)
        drawStageCaption(
          sameChg
            ? curLang === 'bn'
              ? 'একই আধান (+ ও +) একে অপরকে দূরে ঠেলে দেয়! (চুম্বকের সমমেরুর মতো)'
              : 'Same charges (+ & +) push each other apart—just like matching magnet poles!'
            : curLang === 'bn'
            ? 'বিপরীত আধান (+ ও −) একে অপরকে কাছে টানে—এভাবেই পরমাণু ও বিদ্যুৎ কাজ করে!'
            : 'Opposite charges (+ & −) pull together—binding electrons in atoms & powering electricity!',
          '#0369a1',
          '#bae6fd'
        );
        ctx.restore();
      }

      // ================================================================
      // VIEW 3: WEAK NUCLEAR FORCE ("PARTICLE TRANSFORMER & SUN FUEL")
      // ================================================================
      else if (fFocus === 'weak') {
        const nucX = cx - 72;
        const nucY = cy;

        ctx.save();
        // Glowing Sun Mini-Badge on right to connect Weak Force to Sunlight!
        const sunX = Math.min(w - 92, cx + 155);
        const sunY = cy - 68;
        const sunHalo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 44);
        sunHalo.addColorStop(0, 'rgba(245, 158, 11, 0.85)');
        sunHalo.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = sunHalo;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(sunX, sunY, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350f';
        ctx.font = '700 10.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(curLang === 'bn' ? 'সূর্যের জ্বালানি' : 'Powers Sun', sunX, sunY + 34);

        // Violet Weak Interaction Glow around Neutron
        const auraR = 54 + Math.sin(a.time * 4) * 5;
        const aura = ctx.createRadialGradient(nucX, nucY, 12, nucX, nucY, auraR);
        aura.addColorStop(0, 'rgba(124, 58, 237, 0.25)');
        aura.addColorStop(1, 'rgba(124, 58, 237, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(nucX, nucY, auraR, 0, Math.PI * 2);
        ctx.fill();

        // Main Particle (Neutron -> transforms into Proton!)
        const pR = 34;
        const pGrad = ctx.createRadialGradient(nucX - 8, nucY - 8, 4, nucX, nucY, pR);
        if (a.betaConverted) {
          pGrad.addColorStop(0, '#fb7185');
          pGrad.addColorStop(1, '#be123c');
        } else {
          pGrad.addColorStop(0, '#94a3b8');
          pGrad.addColorStop(1, '#334155');
        }
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(nucX, nucY, pR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = a.betaActive ? '#7c3aed' : '#ffffff';
        ctx.lineWidth = a.betaActive ? 4 : 3;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 17px "JetBrains Mono", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(a.betaConverted ? 'p⁺' : 'n⁰', nucX, nucY + 1);

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          a.betaConverted
            ? curLang === 'bn'
              ? 'নতুন প্রোটন (p⁺)'
              : 'Now a Proton (p⁺)'
            : curLang === 'bn'
            ? 'নিউট্রন (n⁰)'
            : 'Neutron (n⁰)',
          nucX,
          nucY + 52
        );

        // Animated Transformation Emission
        if (a.betaActive) {
          if (a.betaT < 1.15) {
            const prog = Math.min(1, a.betaT / 0.9);
            const wx = nucX + 34 + prog * 68;
            ctx.strokeStyle = '#7c3aed';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            for (let k = 0; k <= 14; k++) {
              const f = k / 14;
              const px = nucX + 34 + (wx - (nucX + 34)) * f;
              const py = nucY + Math.sin(f * 18) * 6;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
            ctx.fillStyle = '#7c3aed';
            ctx.beginPath();
            ctx.arc(wx, nucY, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 11px "JetBrains Mono", sans-serif';
            ctx.fillText('W⁻', wx, nucY + 0.5);
          }

          if (a.betaT >= 0.9) {
            const et = Math.min(1.6, a.betaT - 0.9);
            const vx = nucX + 102;
            const ex = vx + et * 76;
            const ey = nucY - et * 42;
            const nx = vx + et * 76;
            const ny = nucY + et * 38;

            drawVectorArrow(
              ctx,
              vx,
              nucY,
              ex,
              ey,
              '#0284c7',
              3,
              10,
              curLang === 'bn' ? 'ইলেকট্রন (e⁻)' : 'Electron (e⁻)',
              { dx: 12, dy: -16 }
            );
            ctx.save();
            ctx.setLineDash([5, 4]);
            drawVectorArrow(
              ctx,
              vx,
              nucY,
              nx,
              ny,
              '#7c3aed',
              2.5,
              8,
              curLang === 'bn' ? 'নিউট্রিনো (ν̄ₑ)' : 'Neutrino (ν̄ₑ)',
              { dx: 12, dy: 16 }
            );
            ctx.restore();
          }
        } else {
          // Idle simple story preview arrow
          drawVectorArrow(
            ctx,
            nucX + 46,
            nucY,
            nucX + 136,
            nucY,
            '#7c3aed',
            3,
            10,
            'n⁰ → p⁺ + e⁻',
            { dy: -18 }
          );
        }

        drawStageCaption(
          curLang === 'bn'
            ? 'দুর্বল বল নিউট্রনকে বদলে প্রোটন ও ইলেকট্রন তৈরি করে — এভাবেই সূর্য আলো দেয়!'
            : 'Weak Force changes a neutron into a proton + electron — the spark that powers stars!',
          '#5b21b6',
          '#ddd6fe'
        );
        ctx.restore();
      }

      // ================================================================
      // VIEW 4: GRAVITATIONAL FORCE ("FALLING APPLE = ORBITING EARTH!")
      // ================================================================
      else if (fFocus === 'gravitational') {
        const leftCX = w * 0.27;
        const rightCX = w * 0.70;

        ctx.save();
        // ---- LEFT SCENE: REALISTIC APPLE TREE ON GRASSY EARTH HILL ----
        // Anchor hill cleanly above the bottom caption strip (zero overlap!)
        const hillBaseY = Math.min(cy + 84, captionY - 26);
        const groundTopY = hillBaseY - 26;

        // Lush Grassy Earth Hill Dome
        const hillGrad = ctx.createLinearGradient(leftCX, groundTopY - 6, leftCX, hillBaseY);
        hillGrad.addColorStop(0, '#4ade80');
        hillGrad.addColorStop(0.55, '#22c55e');
        hillGrad.addColorStop(1, '#15803d');
        ctx.fillStyle = hillGrad;
        ctx.beginPath();
        ctx.moveTo(leftCX - 98, hillBaseY);
        ctx.quadraticCurveTo(leftCX, groundTopY - 22, leftCX + 98, hillBaseY);
        ctx.closePath();
        ctx.fill();

        // Crisp turf rim highlight
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(leftCX - 98, hillBaseY);
        ctx.quadraticCurveTo(leftCX, groundTopY - 22, leftCX + 98, hillBaseY);
        ctx.stroke();

        // Subtle sunlit meadow top arc
        ctx.strokeStyle = 'rgba(187, 247, 208, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(leftCX - 64, hillBaseY - 12);
        ctx.quadraticCurveTo(leftCX, groundTopY - 16, leftCX + 64, hillBaseY - 12);
        ctx.stroke();

        // Delicate grass tuft blades along the hill
        ctx.strokeStyle = '#166534';
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        [-64, -46, -12, 16, 48, 66].forEach((gx, gi) => {
          const gy = groundTopY + (Math.abs(gx) / 98) * 18 - 4;
          ctx.beginPath();
          ctx.moveTo(leftCX + gx, gy);
          ctx.lineTo(leftCX + gx - 2, gy - 6 - (gi % 2) * 2);
          ctx.moveTo(leftCX + gx, gy);
          ctx.lineTo(leftCX + gx + 3, gy - 5);
          ctx.stroke();
        });

        // Earth label comfortably inside hill
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(curLang === 'bn' ? 'পৃথিবী' : 'Earth', leftCX - 2, hillBaseY - 8);

        // Tree Base Coordinates
        const treeX = leftCX - 34;
        const treeBaseY = groundTopY - 2;

        // Soft cast shadow under the tree on grass
        ctx.fillStyle = 'rgba(20, 83, 45, 0.28)';
        ctx.beginPath();
        ctx.ellipse(treeX + 8, treeBaseY + 2, 38, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Realistic Tapered Organic Wood Trunk with Flared Roots
        const barkGrad = ctx.createLinearGradient(treeX - 12, treeBaseY, treeX + 12, treeBaseY);
        barkGrad.addColorStop(0, '#451a03');
        barkGrad.addColorStop(0.35, '#78350f');
        barkGrad.addColorStop(0.75, '#92400e');
        barkGrad.addColorStop(1, '#451a03');
        ctx.fillStyle = barkGrad;
        ctx.beginPath();
        ctx.moveTo(treeX - 16, treeBaseY + 3);
        ctx.quadraticCurveTo(treeX - 8, treeBaseY - 12, treeX - 8, treeBaseY - 42);
        ctx.quadraticCurveTo(treeX - 9, treeBaseY - 72, treeX - 12, treeBaseY - 94);
        ctx.lineTo(treeX + 6, treeBaseY - 94);
        ctx.quadraticCurveTo(treeX + 5, treeBaseY - 68, treeX + 7, treeBaseY - 40);
        ctx.quadraticCurveTo(treeX + 9, treeBaseY - 12, treeX + 17, treeBaseY + 3);
        ctx.closePath();
        ctx.fill();

        // Subtle vertical bark texture lines
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(treeX - 2, treeBaseY - 8);
        ctx.quadraticCurveTo(treeX - 3, treeBaseY - 40, treeX - 1, treeBaseY - 76);
        ctx.moveTo(treeX + 3, treeBaseY - 18);
        ctx.quadraticCurveTo(treeX + 2, treeBaseY - 44, treeX + 3, treeBaseY - 68);
        ctx.stroke();

        // Natural Curved Forked Branches (including graceful right bough holding the apple)
        ctx.strokeStyle = '#78350f';
        ctx.lineCap = 'round';
        // Upper-left bough
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(treeX - 4, treeBaseY - 76);
        ctx.quadraticCurveTo(treeX - 22, treeBaseY - 92, treeX - 34, treeBaseY - 104);
        ctx.stroke();
        // Upper-right crown bough
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(treeX + 2, treeBaseY - 80);
        ctx.quadraticCurveTo(treeX + 16, treeBaseY - 98, treeX + 24, treeBaseY - 110);
        ctx.stroke();
        // Extended organic lower-right apple branch
        ctx.lineWidth = 5.2;
        ctx.beginPath();
        ctx.moveTo(treeX + 4, treeBaseY - 66);
        ctx.quadraticCurveTo(treeX + 30, treeBaseY - 78, treeX + 58, treeBaseY - 74);
        ctx.stroke();
        // Small twig accent on right branch
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(treeX + 36, treeBaseY - 74);
        ctx.quadraticCurveTo(treeX + 46, treeBaseY - 84, treeX + 54, treeBaseY - 88);
        ctx.stroke();

        // Lush Multi-Layered Botanical Canopy (Back Shadow -> Mid Foliage -> Sunlit Highlights)
        const canopyX = treeX - 2;
        const canopyY = treeBaseY - 106;

        // 1. Deep Forest Shadow Layer
        ctx.fillStyle = '#15803d';
        [
          { dx: -34, dy: 12, r: 24 },
          { dx: 36, dy: 12, r: 23 },
          { dx: -14, dy: 18, r: 25 },
          { dx: 16, dy: 18, r: 24 },
          { dx: 0, dy: -4, r: 30 },
        ].forEach((c) => {
          ctx.beginPath();
          ctx.arc(canopyX + c.dx, canopyY + c.dy, c.r, 0, Math.PI * 2);
          ctx.fill();
        });

        // 2. Vibrant Mid-Green Foliage Layer
        ctx.fillStyle = '#16a34a';
        [
          { dx: -38, dy: 2, r: 22 },
          { dx: 34, dy: 3, r: 21 },
          { dx: -18, dy: -16, r: 24 },
          { dx: 16, dy: -15, r: 23 },
          { dx: 0, dy: -24, r: 22 },
          { dx: -6, dy: 6, r: 24 },
          { dx: 18, dy: 8, r: 20 },
        ].forEach((c) => {
          ctx.beginPath();
          ctx.arc(canopyX + c.dx, canopyY + c.dy, c.r, 0, Math.PI * 2);
          ctx.fill();
        });

        // 3. Sunlit Top-Left Canopy Highlights
        ctx.fillStyle = '#22c55e';
        [
          { dx: -26, dy: -12, r: 16 },
          { dx: -4, dy: -24, r: 17 },
          { dx: 18, dy: -12, r: 14 },
          { dx: -32, dy: 2, r: 13 },
        ].forEach((c) => {
          ctx.beginPath();
          ctx.arc(canopyX + c.dx, canopyY + c.dy, c.r, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = 'rgba(134, 239, 172, 0.55)';
        [
          { dx: -20, dy: -19, r: 9 },
          { dx: -2, dy: -31, r: 10 },
          { dx: -34, dy: -4, r: 7 },
        ].forEach((c) => {
          ctx.beginPath();
          ctx.arc(canopyX + c.dx, canopyY + c.dy, c.r, 0, Math.PI * 2);
          ctx.fill();
        });

        // Small decorative leaf cluster on the extended right branch
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.ellipse(treeX + 49, treeBaseY - 84, 9, 4.5, -0.5, 0, Math.PI * 2);
        ctx.ellipse(treeX + 61, treeBaseY - 76, 8, 4, 0.35, 0, Math.PI * 2);
        ctx.fill();

        // Decorative little ripe red apples nestled inside the tree canopy
        [
          { dx: -26, dy: 4 },
          { dx: 8, dy: -12 },
          { dx: 26, dy: 4 },
          { dx: -8, dy: -22 },
        ].forEach((ap) => {
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.arc(canopyX + ap.dx, canopyY + ap.dy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.beginPath();
          ctx.arc(canopyX + ap.dx - 1.5, canopyY + ap.dy - 1.5, 1.4, 0, Math.PI * 2);
          ctx.fill();
        });

        // ---- DETAILED GLOSSY RED FALLING APPLE ----
        const appleX = treeX + 54;
        const appleStartY = treeBaseY - 64;
        const appleDrawY = appleStartY + a.appleY;

        // Subtle landing shadow on grass beneath falling apple
        const shadowScale = 0.45 + (a.appleY / 74) * 0.55;
        ctx.fillStyle = `rgba(20, 83, 45, ${0.18 + (a.appleY / 74) * 0.25})`;
        ctx.beginPath();
        ctx.ellipse(appleX, groundTopY + 7, 10 * shadowScale, 3.2 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // Realistic Apple Shape (soft double-lobe silhouette)
        ctx.save();
        ctx.translate(appleX, appleDrawY);
        const aGrad = ctx.createRadialGradient(-3.5, -4, 1.5, 0, 0, 12.5);
        aGrad.addColorStop(0, '#fca5a5');
        aGrad.addColorStop(0.28, '#ef4444');
        aGrad.addColorStop(0.78, '#dc2626');
        aGrad.addColorStop(1, '#991b1b');
        ctx.fillStyle = aGrad;
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.bezierCurveTo(6.5, -12, 12.5, -5, 10.5, 3);
        ctx.bezierCurveTo(9, 10, 3.5, 11.5, 0, 9.5);
        ctx.bezierCurveTo(-3.5, 11.5, -9, 10, -10.5, 3);
        ctx.bezierCurveTo(-12.5, -5, -6.5, -12, 0, -8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Glossy specular shine on apple
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.ellipse(-4.5, -3.5, 2.2, 4, -0.35, 0, Math.PI * 2);
        ctx.fill();

        // Curved brown stem
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.quadraticCurveTo(1, -13, 3, -15);
        ctx.stroke();

        // Bright green apple leaf
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.ellipse(5.5, -12, 5.2, 2.6, -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Gravity downward pull arrow on Apple (kept cleanly above the Earth label)
        const arrowEndY = Math.min(hillBaseY - 22, appleDrawY + 46);
        if (arrowEndY - (appleDrawY + 12) > 10) {
          drawVectorArrow(
            ctx,
            appleX,
            appleDrawY + 12,
            appleX,
            arrowEndY,
            '#d97706',
            2.8,
            9,
            'F_g',
            { dx: 24, dy: 0 }
          );
        }

        // Equals divider connecting Apple & Orbit!
        ctx.fillStyle = '#d97706';
        ctx.font = '800 22px "JetBrains Mono", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('=', w * 0.46, cy);

        // ---- RIGHT SCENE: SUN HOLDING EARTH IN ORBIT ----
        const orbitR = Math.min(w * 0.19, 118);
        const orbitCY = cy - 4;
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.ellipse(rightCX, orbitCY, orbitR, orbitR * 0.60, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Radiant Sun
        const sunGlow = ctx.createRadialGradient(rightCX, orbitCY, 6, rightCX, orbitCY, 44);
        sunGlow.addColorStop(0, 'rgba(245, 158, 11, 0.95)');
        sunGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(rightCX, orbitCY, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(rightCX, orbitCY, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350f';
        ctx.font = '700 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(curLang === 'bn' ? 'সূর্য' : 'Sun', rightCX, orbitCY + 0.5);

        // Orbiting Earth
        const eAng = a.time * 0.95;
        const ex = rightCX + Math.cos(eAng) * orbitR;
        const ey = orbitCY + Math.sin(eAng) * orbitR * 0.60;

        // Golden Gravitational Rope Vector toward Sun
        const gdx = rightCX - ex;
        const gdy = orbitCY - ey;
        const gLen = Math.hypot(gdx, gdy) || 1;
        drawVectorArrow(
          ctx,
          ex,
          ey,
          ex + (gdx / gLen) * 52,
          ey + (gdy / gLen) * 52,
          '#d97706',
          3,
          9,
          'F_g'
        );

        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(ex, ey, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(ex - 2, ey - 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, 12, 0, Math.PI * 2);
        ctx.stroke();

        // Friendly Unified Caption cleanly below ALL graphics (zero overlap!)
        drawStageCaption(
          curLang === 'bn'
            ? 'আপেল মাটিতে পড়া ও পৃথিবীর সূর্যের চারপাশে ঘোরা — দুটিই একই মহাকর্ষ বলের অদৃশ্য টান!'
            : 'An apple falling and Earth orbiting the Sun are BOTH caused by the exact same Gravitational pull!',
          '#92400e',
          '#fcd34d'
        );
        ctx.restore();
      }

      // ================================================================
      // TOP CANVAS HEADER
      // ================================================================
      const scaleInfo = formatScaleLabel(curScale, curLang);
      const selectedMeta = FUNDAMENTAL_FORCES.find((f) => f.id === fFocus);
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 15px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        selectedMeta
          ? `${curLang === 'bn' ? selectedMeta.nameBn : selectedMeta.nameEn} — ${
              curLang === 'bn' ? selectedMeta.nicknameBn : selectedMeta.nicknameEn
            }`
          : curLang === 'bn'
          ? 'প্রকৃতির ৪টি মৌলিক বল — যেকোনো একটিতে ক্লিক করে খেলো ও শেখো!'
          : 'The 4 Fundamental Forces of Nature — Click any card to play & learn!',
        20,
        28
      );

      ctx.fillStyle = '#0369a1';
      ctx.font = '600 12px "JetBrains Mono", "Hind Siliguri", sans-serif';
      ctx.fillText(
        selectedMeta
          ? `${scaleInfo.name} · r ≈ ${scaleInfo.power}`
          : curLang === 'bn'
          ? 'সবল নিউক্লীয় · তড়িৎচৌম্বক · দুর্বল নিউক্লীয় · মহাকর্ষ'
          : 'Strong Nuclear · Electromagnetic · Weak Nuclear · Gravitational',
        20,
        48
      );
      ctx.restore();

      // ================================================================
      // OVERLAID RELATIVE STRENGTH BAR CHART (Anchored cleanly at bottom)
      // ================================================================
      if (showChart) {
        const chartPad = 14;
        const chartW = w - chartPad * 2;
        const chartX = chartPad;
        const chartY = h - chartH - 10;

        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        roundRectPath(ctx, chartX, chartY, chartW, chartH, 14);
        ctx.fill();
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          curLang === 'bn'
            ? 'কোন বলটি কত শক্তিশালী? (আপেক্ষিক সবলতা — লগারিদমিক স্কেল)'
            : 'Which Force Is Strongest? (Relative Strength — Log Scale)',
          chartX + 14,
          chartY + 19
        );

        const barAreaY = chartY + 32;
        const barRowH = 19.5;
        const labelW = Math.min(132, chartW * 0.28);
        const maxBarW = Math.max(80, chartW - labelW - 88);

        FUNDAMENTAL_FORCES.forEach((f, idx) => {
          const y = barAreaY + idx * barRowH;
          const isHighlighted = fFocus === f.id || fFocus === 'all';
          const norm = Math.max(0.11, 1 + f.logStrength / 44);
          const bw = maxBarW * norm;

          ctx.fillStyle = isHighlighted ? '#020617' : '#64748b';
          ctx.font = `${fFocus === f.id ? '700' : '600'} 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            `${idx + 1}. ${curLang === 'bn' ? f.shortBn : f.shortEn}`,
            chartX + 14,
            y + 7
          );

          ctx.fillStyle = '#f1f5f9';
          roundRectPath(ctx, chartX + labelW, y + 1, maxBarW, 11.5, 6);
          ctx.fill();

          ctx.fillStyle = f.accentHex;
          ctx.globalAlpha = fFocus === f.id || fFocus === 'all' ? 1 : 0.45;
          roundRectPath(ctx, chartX + labelW, y + 1, bw, 11.5, 6);
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.fillStyle = '#0f172a';
          ctx.font = '700 11px "JetBrains Mono", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(f.relativeStrengthLabel.split(' ')[0], chartX + chartW - 14, y + 7);
        });
        ctx.restore();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const dominantId = getDominantForceForScale(logScale);
  const activeForceInfo: FundamentalForceInfo =
    FUNDAMENTAL_FORCES.find(
      (f) => f.id === (focusedForce === 'all' ? dominantId : focusedForce)
    ) ?? FUNDAMENTAL_FORCES[0];

  const currentScaleDisplay = formatScaleLabel(logScale, lang);

  const forceIcons: Record<Exclude<ForceId, 'all'>, React.ReactNode> = {
    strong: <Atom className="w-4 h-4 shrink-0" />,
    electromagnetic: <Zap className="w-4 h-4 shrink-0" />,
    weak: <Radio className="w-4 h-4 shrink-0" />,
    gravitational: <Globe className="w-4 h-4 shrink-0" />,
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4 w-full min-h-[calc(100vh-88px)]">
      {/* LEFT VERTICAL SIDEBAR (Fixed 340px on xl) */}
      <aside className="w-full lg:w-[310px] xl:w-[340px] shrink-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm p-4 flex flex-col gap-3.5 studio-scroll lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-sky-100">
          <h2 className="text-sm font-bold text-slate-950">{t.controlsTitle}</h2>
          <span className="text-xs font-medium text-sky-700">
            {lang === 'bn' ? 'মডিউল ২' : 'Module 2'}
          </span>
        </div>

        {/* Force Focus Selector with Kid-Friendly Subtitles */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600">
            {t.m2ForceFocus}
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectForce('all')}
              className={`w-full text-left px-3 py-2.5 rounded-xl border text-[13px] font-bold flex items-center gap-2 transition-all cursor-pointer ${
                focusedForce === 'all'
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                  : 'bg-white border-sky-100 text-slate-800 hover:border-sky-300 hover:bg-sky-50'
              }`}
            >
              <Orbit className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.m2AllForces}</span>
            </button>

            {FUNDAMENTAL_FORCES.map((f) => {
              const active = focusedForce === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleSelectForce(f.id)}
                  className={`w-full text-left px-3 py-2 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                    active
                      ? `${f.bgTintClass} ${f.borderClass} ${f.textClass} shadow-xs`
                      : 'bg-white border-sky-100 text-slate-800 hover:border-sky-300 hover:bg-sky-50/50'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="mt-0.5" style={{ color: f.accentHex }}>
                      {forceIcons[f.id]}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold leading-tight truncate">
                        {lang === 'bn' ? f.nameBn : f.nameEn}
                      </div>
                      <div className="text-[11px] text-slate-600 leading-tight truncate mt-0.5">
                        {lang === 'bn' ? f.nicknameBn : f.nicknameEn}
                      </div>
                    </div>
                  </div>
                  <span className="font-scientific-mono text-[11px] font-bold text-slate-600 shrink-0">
                    {f.relativeStrengthLabel.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hands-On Interactive Playground Buttons! */}
        <div className="pt-2 border-t border-sky-100 space-y-2">
          <div className="text-xs font-bold text-emerald-800">
            {t.m2InteractiveAction}
          </div>

          {(focusedForce === 'strong' || focusedForce === 'all') && (
            <button
              type="button"
              onClick={triggerPullProtons}
              className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Hand className="w-3.5 h-3.5 shrink-0" />
              <span>{t.m2PullProtons}</span>
            </button>
          )}

          {(focusedForce === 'electromagnetic' || focusedForce === 'all') && (
            <button
              type="button"
              onClick={toggleEmCharges}
              className="w-full py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Magnet className="w-3.5 h-3.5 shrink-0" />
              <span>{emSameCharge ? t.m2FlipToOpp : t.m2FlipToSame}</span>
            </button>
          )}

          {(focusedForce === 'weak' || focusedForce === 'all') && (
            <button
              type="button"
              onClick={triggerBetaDecay}
              className="w-full py-2 px-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{t.m2TriggerBeta}</span>
            </button>
          )}

          {(focusedForce === 'gravitational' || focusedForce === 'all') && (
            <button
              type="button"
              onClick={triggerDropApple}
              className="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Apple className="w-3.5 h-3.5 shrink-0" />
              <span>{t.m2DropApple}</span>
            </button>
          )}

          {betaDecayRunning && (
            <div className="p-2 rounded-xl bg-violet-50 border border-violet-200 text-[11.5px] font-semibold text-violet-900 leading-snug">
              {t.m2BetaActive}
            </div>
          )}
        </div>

        {/* Continuous Cosmic-to-Nuclear Scale Zoom Slider */}
        <div className="pt-2 border-t border-sky-100 space-y-2.5">
          <ProgressiveSlider
            label={t.m2ScaleZoom}
            value={logScale}
            min={-18}
            max={11}
            step={0.5}
            displayValue={currentScaleDisplay.power}
            onChange={handleScaleChange}
            ticks={[
              { value: -17.5, label: '10⁻¹⁸ m' },
              { value: -15, label: '10⁻¹⁵ m' },
              { value: -10, label: '10⁻¹⁰ m' },
              { value: 11, label: '10¹¹ m' },
            ]}
          />

          <button
            type="button"
            onClick={() => setShowStrengthChart((prev) => !prev)}
            className={`w-full py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              showStrengthChart
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{t.m2ShowChart}</span>
          </button>
        </div>
      </aside>

      {/* CENTER CANVAS STAGE */}
      <section className="flex-1 min-w-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
        <div
          ref={containerRef}
          className="relative flex-1 w-full min-h-[480px] lg:min-h-[560px]"
        >
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="block w-full h-full cursor-pointer"
          />
        </div>
      </section>

      {/* RIGHT TELEMETRY PANEL (Fixed 330px on xl) */}
      <aside className="w-full lg:w-[300px] xl:w-[330px] shrink-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm p-4 flex flex-col gap-3.5 studio-scroll lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-sky-100">
          <h2 className="text-sm font-bold text-slate-950">{t.telemetryTitle}</h2>
          <span className="font-scientific-mono text-xs font-bold text-sky-700">
            {currentScaleDisplay.power}
          </span>
        </div>

        {/* Kid-Friendly Simple Explanation & Everyday Examples Box */}
        <div
          className={`p-3.5 rounded-xl border space-y-2.5 ${activeForceInfo.bgTintClass} ${activeForceInfo.borderClass}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className={`text-sm font-extrabold ${activeForceInfo.textClass}`}>
                {lang === 'bn' ? activeForceInfo.nameBn : activeForceInfo.nameEn}
              </div>
              <div className="text-xs font-semibold text-slate-700">
                {lang === 'bn' ? activeForceInfo.nicknameBn : activeForceInfo.nicknameEn}
              </div>
            </div>
            <span className="font-scientific-mono text-xs font-bold bg-white/90 px-2 py-0.5 rounded-md border border-slate-200 text-slate-950 shrink-0">
              {activeForceInfo.relativeStrengthLabel.split(' ')[0]}
            </span>
          </div>

          <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200/80 space-y-1">
            <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-emerald-800">
              <Lightbulb className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span>{t.m2SimpleTitle}</span>
            </div>
            <p className="text-[12.5px] text-slate-900 leading-relaxed font-medium">
              {lang === 'bn' ? activeForceInfo.simpleIdeaBn : activeForceInfo.simpleIdeaEn}
            </p>
          </div>

          <div className="space-y-1 text-xs text-slate-800">
            <div className="font-bold text-slate-700">{t.m2EverydayTitle}:</div>
            <div className="text-slate-900 leading-snug">
              {lang === 'bn' ? activeForceInfo.everydayBn : activeForceInfo.everydayEn}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-900/10 space-y-1 text-xs text-slate-800">
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold text-slate-600 shrink-0">
                {t.m2Range}:
              </span>
              <span className="font-bold text-right">
                {lang === 'bn' ? activeForceInfo.rangeBn : activeForceInfo.rangeEn}
              </span>
            </div>
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold text-slate-600 shrink-0">
                {t.m2Particles}:
              </span>
              <span className="font-medium text-right">
                {lang === 'bn'
                  ? activeForceInfo.particlesBn
                  : activeForceInfo.particlesEn}
              </span>
            </div>
          </div>
        </div>

        {/* Simple Comparison Table of All 4 Fundamental Forces */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-800">
            {t.m2CompareTable}
          </div>
          <div className="overflow-hidden rounded-xl border border-sky-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-sky-50 border-b border-sky-200 text-slate-700">
                  <th className="py-2 px-2.5 font-bold">{t.m2ColForce}</th>
                  <th className="py-2 px-2 font-bold text-right">{t.m2ColStrength}</th>
                  <th className="py-2 px-2.5 font-bold text-right">{t.m2ColRange}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100 bg-white">
                {FUNDAMENTAL_FORCES.map((f) => {
                  const selected = activeForceInfo.id === f.id;
                  return (
                    <tr
                      key={f.id}
                      onClick={() => handleSelectForce(f.id)}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-emerald-50/70' : 'hover:bg-sky-50/60'
                      }`}
                    >
                      <td className="py-2 px-2.5 font-semibold text-slate-900">
                        <div>{lang === 'bn' ? f.shortBn : f.shortEn}</div>
                        <div className="text-[10.5px] font-normal text-slate-500">
                          {lang === 'bn' ? f.nicknameBn : f.nicknameEn}
                        </div>
                      </td>
                      <td className="py-2 px-2 font-scientific-mono font-bold text-right text-slate-900">
                        {f.relativeStrengthLabel.split(' ')[0]}
                      </td>
                      <td className="py-2 px-2.5 text-right text-[11px] text-slate-600 whitespace-nowrap">
                        {f.id === 'strong'
                          ? '10⁻¹⁵ m'
                          : f.id === 'weak'
                          ? '10⁻¹⁸ m'
                          : lang === 'bn'
                          ? 'অসীম'
                          : '∞'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </aside>
    </div>
  );
};
