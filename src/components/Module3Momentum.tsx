import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  CheckCircle2,
  Equal,
  Pause,
  Play,
  RotateCcw,
  Truck,
  Zap,
} from 'lucide-react';
import { Language } from '../types/physics';
import { getText } from '../data/translations';
import { ProgressiveSlider } from './ProgressiveSlider';
import {
  drawScientificGrid,
  drawVectorArrow,
  roundRectPath,
  setupHiDPICanvas,
} from '../utils/canvasHelpers';

interface Module3MomentumProps {
  lang: Language;
  resetSignal: number;
}

function formatEnergy(joules: number): string {
  if (joules >= 1_000_000) return `${(joules / 1_000_000).toFixed(2)} MJ`;
  if (joules >= 1_000) return `${(joules / 1_000).toFixed(2)} kJ`;
  return `${joules.toFixed(1)} J`;
}

function formatNum(n: number): string {
  if (n >= 10000) return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (n >= 100) return n.toLocaleString('en-US', { maximumFractionDigits: 1 });
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export const Module3Momentum: React.FC<Module3MomentumProps> = ({
  lang,
  resetSignal,
}) => {
  const t = getText(lang);

  // Track A: Heavy Body (Truck)
  const [m1, setM1] = useState<number>(1500); // kg (500 - 5000)
  const [v1, setV1] = useState<number>(4); // m/s (1 - 30)

  // Track B: Light High-Speed Body (Bullet / Ball / Sphere)
  const [m2, setM2] = useState<number>(2.5); // kg (0.01 - 5.0)
  const [v2, setV2] = useState<number>(240); // m/s (5 - 600)

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [impactStats, setImpactStats] = useState<{ comp1: number; comp2: number }>({
    comp1: 0,
    comp2: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const p1 = m1 * v1;
  const p2 = m2 * v2;
  const ek1 = 0.5 * m1 * v1 * v1;
  const ek2 = 0.5 * m2 * v2 * v2;
  const ratio = p2 > 0 ? p1 / p2 : 0;
  const isMomentumMatched = Math.abs(p1 - p2) / Math.max(p1, p2, 1) < 0.015;

  const simRef = useRef({
    running: false,
    // Normalized track progress [0..1] up to impact block
    pos1: 0,
    pos2: 0,
    hit1: false,
    hit2: false,
    // Spring compression [0..1]
    comp1: 0,
    comp2: 0,
    compVel1: 0,
    compVel2: 0,
    peakComp1: 0,
    peakComp2: 0,
    impactFlash1: 0,
    impactFlash2: 0,
    wheelAngle: 0,
  });

  const resetTrack = useCallback(() => {
    const s = simRef.current;
    s.running = false;
    s.pos1 = 0;
    s.pos2 = 0;
    s.hit1 = false;
    s.hit2 = false;
    s.comp1 = 0;
    s.comp2 = 0;
    s.compVel1 = 0;
    s.compVel2 = 0;
    s.peakComp1 = 0;
    s.peakComp2 = 0;
    s.impactFlash1 = 0;
    s.impactFlash2 = 0;
    setIsRunning(false);
    setImpactStats({ comp1: 0, comp2: 0 });
  }, []);

  useEffect(() => {
    setM1(1500);
    setV1(4);
    setM2(2.5);
    setV2(240);
    resetTrack();
  }, [resetSignal, resetTrack]);

  // Reset track positions cleanly if user changes mass/velocity while impacted
  const updateParam = useCallback(
    (setter: React.Dispatch<React.SetStateAction<number>>, value: number) => {
      setter(value);
      if (simRef.current.hit1 || simRef.current.hit2) {
        resetTrack();
      }
    },
    [resetTrack]
  );

  const toggleLaunch = useCallback(() => {
    const s = simRef.current;
    if (s.hit1 && s.hit2) {
      resetTrack();
      s.running = true;
      setIsRunning(true);
      return;
    }
    s.running = !s.running;
    setIsRunning(s.running);
  }, [resetTrack]);

  const handleMatchMomentum = useCallback(() => {
    resetTrack();
    // Solve p1 = p2 cleanly within slider ranges: m2 in [0.01, 5.0], v2 in [5, 600] (max p2 = 3000)
    const maxP2 = 5.0 * 600; // 3000 kg*m/s
    let targetM1 = m1;
    let targetV1 = v1;
    let targetP = targetM1 * targetV1;

    if (targetP > maxP2) {
      // Adjust v1 so truck momentum fits within Track B's attainable range
      targetV1 = Math.max(1, Math.floor((maxP2 / targetM1) * 2) / 2);
      if (targetM1 * targetV1 > maxP2) {
        targetM1 = 1000;
        targetV1 = 2;
      }
      targetP = targetM1 * targetV1;
      setM1(targetM1);
      setV1(targetV1);
    }

    // Try preserving m2 if v2 = targetP / m2 fits [5, 600]
    const idealV2 = targetP / m2;
    if (idealV2 >= 5 && idealV2 <= 600) {
      setV2(Math.round(idealV2 * 10) / 10);
    } else {
      // Pick dramatic high speed for Track B and solve m2 cleanly
      const chosenV2 = targetP >= 600 ? 500 : targetP >= 120 ? 300 : 100;
      const computedM2 = Math.min(5.0, Math.max(0.01, Math.round((targetP / chosenV2) * 100) / 100));
      const exactV2 = Math.min(600, Math.max(5, Math.round((targetP / computedM2) * 10) / 10));
      setM2(computedM2);
      setV2(exactV2);
    }
  }, [m1, v1, m2, resetTrack]);

  const applyPreset = useCallback(
    (preset: 'equal' | 'bullet' | 'cricket') => {
      resetTrack();
      if (preset === 'equal') {
        setM1(1000);
        setV1(2);
        setM2(4.0);
        setV2(500);
      } else if (preset === 'bullet') {
        setM1(1200);
        setV1(4);
        setM2(0.02);
        setV2(600);
      } else {
        setM1(2000);
        setV1(8);
        setM2(0.16);
        setV2(45);
      }
    },
    [resetTrack]
  );

  const paramsRef = useRef({ m1, v1, m2, v2, p1, p2, ek1, ek2, lang });
  paramsRef.current = { m1, v1, m2, v2, p1, p2, ek1, ek2, lang };

  // 60 FPS Dual-Lane Momentum Track Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastSync = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.04);
      lastTime = now;

      const rect = container.getBoundingClientRect();
      const w = Math.max(340, rect.width);
      const h = Math.max(440, rect.height);
      const ctx = setupHiDPICanvas(canvas, w, h);
      if (!ctx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const s = simRef.current;
      const {
        m1: curM1,
        v1: curV1,
        m2: curM2,
        v2: curV2,
        p1: curP1,
        p2: curP2,
        lang: curLang,
      } = paramsRef.current;

      // Normalize momentum for consistent visual comparison on both lanes
      const refMomentum = Math.max(curP1, curP2, 2000);
      const targetComp1 = Math.min(1, curP1 / refMomentum);
      const targetComp2 = Math.min(1, curP2 / refMomentum);

      // Physics Update
      if (s.running) {
        // Log-compressed visual travel speed so both 2 m/s truck and 600 m/s bullet are thrilling to watch!
        const speedVis1 = 0.24 + (curV1 / 30) * 0.55;
        const speedVis2 = 0.34 + Math.min(1, Math.log10(curV2 + 1) / 2.8) * 1.15;

        if (!s.hit1) {
          s.pos1 += speedVis1 * dt;
          s.wheelAngle += speedVis1 * 18 * dt;
          if (s.pos1 >= 1) {
            s.pos1 = 1;
            s.hit1 = true;
            s.compVel1 = targetComp1 * 6.8;
            s.impactFlash1 = 1;
          }
        }
        if (!s.hit2) {
          s.pos2 += speedVis2 * dt;
          if (s.pos2 >= 1) {
            s.pos2 = 1;
            s.hit2 = true;
            s.compVel2 = targetComp2 * 7.8;
            s.impactFlash2 = 1;
          }
        }
      }

      // Spring-damper block compression dynamics after impact
      if (s.hit1) {
        const force1 = (targetComp1 * 0.85 - s.comp1) * 32 - s.compVel1 * 5.8;
        s.compVel1 += force1 * dt;
        s.comp1 = Math.max(0, Math.min(1, s.comp1 + s.compVel1 * dt));
        if (s.comp1 > s.peakComp1) s.peakComp1 = s.comp1;
        s.impactFlash1 = Math.max(0, s.impactFlash1 - dt * 2.5);
      }
      if (s.hit2) {
        const force2 = (targetComp2 * 0.85 - s.comp2) * 36 - s.compVel2 * 6.0;
        s.compVel2 += force2 * dt;
        s.comp2 = Math.max(0, Math.min(1, s.comp2 + s.compVel2 * dt));
        if (s.comp2 > s.peakComp2) s.peakComp2 = s.comp2;
        s.impactFlash2 = Math.max(0, s.impactFlash2 - dt * 2.5);
      }

      // Background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#f8fcff');
      bgGrad.addColorStop(1, '#eef7ff');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);
      drawScientificGrid(ctx, w, h, 36, 'rgba(2, 132, 199, 0.065)');

      // Canvas Title
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 15px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        curLang === 'bn'
          ? 'দ্বৈত-লেন ভরবেগ ট্র্যাক ও স্প্রিং আঘাত ব্লক পরীক্ষা (p = mv)'
          : 'Dual-Lane Momentum Track & Calibrated Ballistic Spring Rig (p = mv)',
        20,
        30
      );
      ctx.fillStyle = '#475569';
      ctx.font = '500 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        curLang === 'bn'
          ? 'সবুজ তীরচিহ্ন (p⃗) ভরবেগের মান নির্দেশ করে; সমান ভরবেগে উভয় স্প্রিং ব্লক সমান সংকুচিত হয়'
          : 'Emerald vector arrows (p⃗) scale with momentum; equal momentum compresses both spring blocks equally',
        20,
        50
      );
      ctx.restore();

      const trackLeft = 36;
      const wallX = w - 34;
      const springMaxTravel = Math.min(125, w * 0.2);
      const blockBaseX = wallX - springMaxTravel - 26;

      const midY = 64 + (h - 64) * 0.5;
      const laneGap = Math.min(208, Math.max(176, (h - 110) * 0.42));
      const lane1Y = Math.max(
        185,
        Math.min(h - laneGap - 52, Math.round(midY - laneGap * 0.32))
      );
      const lane2Y = Math.round(lane1Y + laneGap);

      // Helper to draw a calibrated track rail + spring-loaded ballistic block
      const drawTrackAndRig = (
        yBase: number,
        laneTitle: string,
        comp: number,
        peak: number,
        flash: number,
        accentColor: string
      ) => {
        ctx.save();
        // Lane Title
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 13px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(laneTitle, trackLeft, yBase - 116);

        // Rail base deck
        ctx.fillStyle = '#e2e8f0';
        roundRectPath(ctx, trackLeft, yBase, wallX - trackLeft + 8, 12, 4);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Ruler ticks along track
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1;
        for (let tx = trackLeft + 16; tx < blockBaseX - 10; tx += 28) {
          ctx.beginPath();
          ctx.moveTo(tx, yBase + 1);
          ctx.lineTo(tx, yBase + 7);
          ctx.stroke();
        }

        // Rigid right anchor wall
        ctx.fillStyle = '#334155';
        roundRectPath(ctx, wallX - 8, yBase - 84, 16, 96, 4);
        ctx.fill();
        // Hatch lines on wall
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.2;
        for (let hy = yBase - 78; hy < yBase + 6; hy += 12) {
          ctx.beginPath();
          ctx.moveTo(wallX - 6, hy);
          ctx.lineTo(wallX + 6, hy + 8);
          ctx.stroke();
        }

        // Helical Steel Compression Spring between Block and Anchor Wall
        const disp = comp * (springMaxTravel - 24);
        const curBlockX = blockBaseX + disp;
        const springStartX = curBlockX + 26;
        const springEndX = wallX - 8;
        const springY = yBase - 34;

        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(springStartX, springY);
        const coils = 9;
        const span = Math.max(12, springEndX - springStartX);
        for (let i = 1; i < coils; i++) {
          const sx = springStartX + (i / coils) * span;
          const sy = springY + (i % 2 === 0 ? -13 : 13);
          ctx.lineTo(sx, sy);
        }
        ctx.lineTo(springEndX, springY);
        ctx.stroke();

        // Ballistic Impact Block
        const blockGrad = ctx.createLinearGradient(curBlockX, yBase - 70, curBlockX + 26, yBase);
        blockGrad.addColorStop(0, '#ffffff');
        blockGrad.addColorStop(1, '#cbd5e1');
        ctx.fillStyle = blockGrad;
        roundRectPath(ctx, curBlockX, yBase - 68, 26, 67, 5);
        ctx.fill();
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Impact clay face strip on left edge of block
        ctx.fillStyle = accentColor;
        roundRectPath(ctx, curBlockX, yBase - 62, 6, 55, 3);
        ctx.fill();

        // Impact shock glow
        if (flash > 0.02) {
          ctx.fillStyle = `rgba(5, 150, 105, ${flash * 0.45})`;
          ctx.beginPath();
          ctx.arc(curBlockX, yBase - 34, 18 + (1 - flash) * 28, 0, Math.PI * 2);
          ctx.fill();
        }

        // Calibrated Compression Gauge Bar underneath spring
        const gaugeY = yBase + 22;
        ctx.fillStyle = '#e0f2fe';
        roundRectPath(ctx, blockBaseX, gaugeY, springMaxTravel, 8, 4);
        ctx.fill();
        ctx.fillStyle = '#059669';
        roundRectPath(ctx, blockBaseX, gaugeY, Math.max(0, peak * (springMaxTravel - 24) + (peak > 0 ? 12 : 0)), 8, 4);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 10.5px "JetBrains Mono", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(
          `${Math.round(peak * 100)}%`,
          wallX,
          gaugeY + 7
        );

        ctx.restore();
        return curBlockX;
      };

      const curBlock1X = drawTrackAndRig(
        lane1Y,
        curLang === 'bn'
          ? `ট্র্যাক A: ভারী ট্রাক (${curM1} kg, ${curV1} m/s)`
          : `Track A: Heavy Truck (${curM1} kg, ${curV1} m/s)`,
        s.comp1,
        s.peakComp1,
        s.impactFlash1,
        '#0284c7'
      );

      const curBlock2X = drawTrackAndRig(
        lane2Y,
        curLang === 'bn'
          ? `ট্র্যাক B: ${
              curM2 <= 0.15 ? 'দ্রুত বুলেট' : curM2 <= 0.6 ? 'ক্রিকেট বল' : 'স্টিলের গোলক'
            } (${curM2.toFixed(2)} kg, ${curV2} m/s)`
          : `Track B: ${
              curM2 <= 0.15 ? 'High-Speed Bullet' : curM2 <= 0.6 ? 'Cricket Ball' : 'Steel Sphere'
            } (${curM2.toFixed(2)} kg, ${curV2} m/s)`,
        s.comp2,
        s.peakComp2,
        s.impactFlash2,
        '#e11d48'
      );

      // ================================================================
      // DRAW TRACK A: LOADED CARGO TRUCK
      // ================================================================
      const truckW = 104;
      const truckH = 48;
      const start1X = trackLeft + 14;
      const impact1X = curBlock1X - truckW;
      const truckX = start1X + s.pos1 * (impact1X - start1X);
      const truckY = lane1Y - truckH - 12;

      ctx.save();
      // Cargo Bed + Dynamic Load Crates scaled by m1
      ctx.fillStyle = '#0284c7';
      roundRectPath(ctx, truckX, truckY + 12, 68, 36, 5);
      ctx.fill();
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Stacked mass crates inside truck bed
      const crateCount = Math.max(1, Math.min(5, Math.round(curM1 / 1000)));
      for (let c = 0; c < crateCount; c++) {
        const cx = truckX + 5 + (c % 3) * 20;
        const cy = truckY + (c < 3 ? 2 : -10);
        ctx.fillStyle = '#f59e0b';
        roundRectPath(ctx, cx, cy, 17, 13, 2);
        ctx.fill();
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Truck Cab (right front)
      ctx.fillStyle = '#ffffff';
      roundRectPath(ctx, truckX + 70, truckY + 8, 34, 40, 6);
      ctx.fill();
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Cab Windshield
      ctx.fillStyle = '#bae6fd';
      roundRectPath(ctx, truckX + 82, truckY + 14, 18, 15, 3);
      ctx.fill();

      // Truck Mass Label on side
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${curM1}kg`, truckX + 34, truckY + 34);

      // Wheels
      [truckX + 20, truckX + 54, truckX + 86].forEach((wx) => {
        ctx.save();
        ctx.translate(wx, lane1Y - 12);
        ctx.rotate(s.wheelAngle);
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Attached Emerald Momentum Vector Arrow for Track A
      const maxVecLen = Math.min(185, (blockBaseX - start1X) * 0.56);
      const vecLen1 = Math.max(30, (curP1 / refMomentum) * maxVecLen);
      drawVectorArrow(
        ctx,
        truckX + truckW * 0.5,
        truckY - 26,
        truckX + truckW * 0.5 + vecLen1,
        truckY - 26,
        '#059669',
        4,
        12,
        `p₁ = ${formatNum(curP1)} kg·m/s`,
        { dy: -16 }
      );
      ctx.restore();

      // ================================================================
      // DRAW TRACK B: LIGHT HIGH-SPEED BODY (BULLET / BALL / SPHERE)
      // ================================================================
      const objW = curM2 <= 0.15 ? 42 : curM2 <= 0.6 ? 28 : 38;
      const start2X = trackLeft + 34;
      const impact2X = curBlock2X - objW;
      const objX = start2X + s.pos2 * (impact2X - start2X);
      const objCenterY = lane2Y - 34;

      ctx.save();
      // High-velocity slipstream / Mach shock lines when moving or high v2
      if (curV2 >= 120 && !s.hit2) {
        ctx.strokeStyle = 'rgba(225, 29, 72, 0.35)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(objX + objW - 4, objCenterY);
        ctx.lineTo(objX - 24, objCenterY - 22);
        ctx.moveTo(objX + objW - 4, objCenterY);
        ctx.lineTo(objX - 24, objCenterY + 22);
        ctx.stroke();
      }

      if (curM2 <= 0.15) {
        // Aerodynamic Brass Rifle Bullet
        const bGrad = ctx.createLinearGradient(objX, objCenterY - 9, objX, objCenterY + 9);
        bGrad.addColorStop(0, '#fcd34d');
        bGrad.addColorStop(0.5, '#d97706');
        bGrad.addColorStop(1, '#92400e');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.moveTo(objX, objCenterY - 8);
        ctx.lineTo(objX + 24, objCenterY - 8);
        ctx.quadraticCurveTo(objX + 42, objCenterY, objX + 24, objCenterY + 8);
        ctx.lineTo(objX, objCenterY + 8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (curM2 <= 0.6) {
        // Stitched Crimson Cricket Ball
        const r = 14;
        const cGrad = ctx.createRadialGradient(
          objX + r - 4,
          objCenterY - 4,
          2,
          objX + r,
          objCenterY,
          r
        );
        cGrad.addColorStop(0, '#fb7185');
        cGrad.addColorStop(1, '#9f1239');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.arc(objX + r, objCenterY, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.arc(objX + r, objCenterY, r - 3, -0.8, 0.8);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Machined Cobalt Steel Sphere
        const r = 14 + Math.min(9, (curM2 / 5) * 9);
        const sGrad = ctx.createRadialGradient(
          objX + r - 5,
          objCenterY - 5,
          2,
          objX + r,
          objCenterY,
          r
        );
        sGrad.addColorStop(0, '#94a3b8');
        sGrad.addColorStop(0.55, '#334155');
        sGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.arc(objX + r, objCenterY, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Attached Emerald Momentum Vector Arrow for Track B (exact same scale as Track A!)
      const vecLen2 = Math.max(30, (curP2 / refMomentum) * maxVecLen);
      drawVectorArrow(
        ctx,
        objX + objW * 0.5,
        objCenterY - 38,
        objX + objW * 0.5 + vecLen2,
        objCenterY - 38,
        '#059669',
        4,
        12,
        `p₂ = ${formatNum(curP2)} kg·m/s`,
        { dy: -16 }
      );
      ctx.restore();

      if (now - lastSync > 80) {
        lastSync = now;
        setImpactStats({
          comp1: Math.round(s.peakComp1 * 100),
          comp2: Math.round(s.peakComp2 * 100),
        });
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const maxP = Math.max(p1, p2, 1);
  const ekRatio = ek1 > 0 ? ek2 / ek1 : 0;

  return (
    <div className="flex flex-col lg:flex-row gap-4 w-full min-h-[calc(100vh-88px)]">
      {/* LEFT VERTICAL SIDEBAR (Fixed 340px on xl) */}
      <aside className="w-full lg:w-[310px] xl:w-[340px] shrink-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm p-4 flex flex-col gap-4 studio-scroll lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-sky-100">
          <h2 className="text-sm font-bold text-slate-950">{t.controlsTitle}</h2>
          <span className="text-xs font-medium text-sky-700">
            {lang === 'bn' ? 'মডিউল ৩' : 'Module 3'}
          </span>
        </div>

        {/* Track A Controls */}
        <div className="space-y-3 p-3 rounded-xl bg-sky-50/70 border border-sky-200">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-900">
            <Truck className="w-4 h-4 text-sky-700 shrink-0" />
            <span>{t.m3TrackA}</span>
          </div>
          <ProgressiveSlider
            label={t.m3Mass1}
            value={m1}
            min={500}
            max={5000}
            step={50}
            unit="kg"
            onChange={(val) => updateParam(setM1, val)}
          />
          <ProgressiveSlider
            label={t.m3Vel1}
            value={v1}
            min={1}
            max={30}
            step={0.5}
            unit="m/s"
            displayValue={`${v1.toFixed(1)} m/s`}
            onChange={(val) => updateParam(setV1, val)}
          />
        </div>

        {/* Track B Controls */}
        <div className="space-y-3 p-3 rounded-xl bg-rose-50/50 border border-rose-200">
          <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
            <Zap className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{t.m3TrackB}</span>
          </div>
          <ProgressiveSlider
            label={t.m3Mass2}
            value={m2}
            min={0.01}
            max={5.0}
            step={0.01}
            displayValue={`${m2.toFixed(2)} kg`}
            onChange={(val) => updateParam(setM2, val)}
          />
          <ProgressiveSlider
            label={t.m3Vel2}
            value={v2}
            min={5}
            max={600}
            step={1}
            displayValue={`${v2.toFixed(0)} m/s`}
            onChange={(val) => updateParam(setV2, val)}
          />
        </div>

        {/* Playback & One-Click Match Momentum Controls */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleLaunch}
              className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isRunning ? t.m3Pause : t.m3Launch}</span>
            </button>

            <button
              type="button"
              onClick={resetTrack}
              className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.reset}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleMatchMomentum}
            className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Equal className="w-4 h-4" />
            <span>{t.m3MatchBtn}</span>
          </button>
        </div>

        {/* Quick Pedagogical Presets */}
        <div className="pt-2 border-t border-sky-100 space-y-1.5">
          <div className="text-xs font-semibold text-slate-600">{t.m3Presets}</div>
          <div className="grid grid-cols-1 gap-1.5">
            {[
              { id: 'equal' as const, label: t.m3PresetEqual },
              { id: 'bullet' as const, label: t.m3PresetBullet },
              { id: 'cricket' as const, label: t.m3PresetCricket },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="w-full text-left px-3 py-2 rounded-lg bg-white hover:bg-sky-50 border border-sky-200 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* CENTER CANVAS STAGE */}
      <section className="flex-1 min-w-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
        <div
          ref={containerRef}
          className="relative flex-1 w-full min-h-[460px] lg:min-h-[560px]"
        >
          <canvas ref={canvasRef} className="block w-full h-full" />
        </div>
      </section>

      {/* RIGHT TELEMETRY PANEL (Fixed 330px on xl) */}
      <aside className="w-full lg:w-[300px] xl:w-[330px] shrink-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm p-4 flex flex-col gap-3.5 studio-scroll lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-sky-100">
          <h2 className="text-sm font-bold text-slate-950">{t.telemetryTitle}</h2>
          <span className="font-scientific-mono text-xs font-bold text-emerald-700">
            p = mv
          </span>
        </div>

        {/* Exact Equality Indicator */}
        {isMomentumMatched && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{t.m3EqualBadge}</span>
          </div>
        )}

        {/* Momentum Vector Readouts */}
        <div className="space-y-2.5">
          <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">{t.m3MomentumA}</span>
              <span className="font-scientific-mono text-sm font-extrabold text-emerald-700">
                {formatNum(p1)} kg·m/s
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-sky-100 overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-150"
                style={{ width: `${Math.max(4, (p1 / maxP) * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-scientific-mono text-slate-600">
              <span>
                {m1} kg × {v1} m/s
              </span>
              <span>
                {t.m3SpringComp}: {impactStats.comp1}%
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">{t.m3MomentumB}</span>
              <span className="font-scientific-mono text-sm font-extrabold text-emerald-700">
                {formatNum(p2)} kg·m/s
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-rose-100 overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-150"
                style={{ width: `${Math.max(4, (p2 / maxP) * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-scientific-mono text-slate-600">
              <span>
                {m2.toFixed(2)} kg × {v2.toFixed(0)} m/s
              </span>
              <span>
                {t.m3SpringComp}: {impactStats.comp2}%
              </span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-sky-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">{t.m3Ratio}</span>
            <span className="font-scientific-mono text-sm font-extrabold text-slate-950">
              {ratio.toFixed(2)} : 1
            </span>
          </div>
        </div>

        {/* Kinetic Energy Contrast Card */}
        <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
          <div className="text-xs font-bold text-amber-950">{t.m3EnergyHeader}</div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2 rounded-lg bg-white border border-amber-200">
              <div className="text-[10.5px] font-semibold text-slate-500">E_k1 (Truck)</div>
              <div className="font-scientific-mono text-xs font-extrabold text-slate-950 mt-0.5">
                {formatEnergy(ek1)}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white border border-amber-200">
              <div className="text-[10.5px] font-semibold text-slate-500">E_k2 (Body B)</div>
              <div className="font-scientific-mono text-xs font-extrabold text-rose-700 mt-0.5">
                {formatEnergy(ek2)}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between text-[11.5px] font-semibold text-amber-900">
            <span>E_k2 / E_k1</span>
            <span className="font-scientific-mono font-bold">
              {ekRatio >= 100 ? ekRatio.toFixed(0) : ekRatio.toFixed(2)}×
            </span>
          </div>
          <p className="text-[11.5px] text-slate-700 leading-relaxed">
            {t.m3EnergyNote}
          </p>
        </div>

        {/* SI Unit & Dimension Breakdown */}
        <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5 mt-auto">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-950">{t.m3DimHeader}</span>
            <span className="font-scientific-mono text-xs font-extrabold text-emerald-800">
              {t.m3Formula}
            </span>
          </div>
          <div className="font-scientific-mono text-xs font-semibold text-slate-800">
            {t.m3SiUnit}
          </div>
          <div className="font-scientific-mono text-xs font-bold text-sky-900">
            {t.m3Dimension}
          </div>
          <p className="text-[11.5px] text-slate-700 leading-snug">{t.m3VectorNote}</p>
        </div>
      </aside>
    </div>
  );
};
