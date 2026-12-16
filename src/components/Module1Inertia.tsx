import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ArrowRight,
  Bus,
  CheckCircle2,
  Coins,
  Flame,
  Gauge,
  OctagonAlert,
  Play,
  RotateCcw,
  Sparkles,
  Umbrella,
  Wind,
} from 'lucide-react';
import {
  CarpetSubMode,
  InertiaExperiment,
  InertiaType,
  Language,
} from '../types/physics';
import { getText } from '../data/translations';
import { ProgressiveSlider } from './ProgressiveSlider';
import {
  drawScientificGrid,
  drawVectorArrow,
  roundRectPath,
  setupHiDPICanvas,
} from '../utils/canvasHelpers';

interface Module1InertiaProps {
  lang: Language;
  resetSignal: number;
}

interface TelemetryM1 {
  netForce: number;
  accel: number;
  velocity: number;
  inertiaType: InertiaType;
  phaseText: string;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  detached: boolean;
  alpha: number;
  origX: number;
  origY: number;
}

interface WaterDroplet {
  angle: number;
  radius: number;
  detached: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  origX: number;
  origY: number;
  trail: { x: number; y: number }[];
  size: number;
}

export const Module1Inertia: React.FC<Module1InertiaProps> = ({
  lang,
  resetSignal,
}) => {
  const t = getText(lang);

  const [experiment, setExperiment] = useState<InertiaExperiment>('coin');
  const [carpetSubMode, setCarpetSubMode] = useState<CarpetSubMode>('carpet');

  // Interactive parameters
  const [flickForce, setFlickForce] = useState<number>(48); // Newtons
  const [frictionCoef, setFrictionCoef] = useState<number>(0.18); // mu_s
  const [busTargetAccel, setBusTargetAccel] = useState<number>(0); // m/s^2
  const [beatStrength, setBeatStrength] = useState<number>(75); // %
  const [umbrellaSpeed, setUmbrellaSpeed] = useState<number>(11); // rad/s

  const [telemetry, setTelemetry] = useState<TelemetryM1>({
    netForce: 0,
    accel: 0,
    velocity: 0,
    inertiaType: 'equilibrium',
    phaseText: 'ready',
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Mutable high-FPS physics state ref
  const simRef = useRef({
    // Experiment 1: Coin & Card
    coinMode: 'idle' as 'idle' | 'flick' | 'pull',
    cardX: 0,
    cardVx: 0,
    cardRot: 0,
    coinX: 0,
    coinY: 0,
    coinVx: 0,
    coinVy: 0,
    coinLanded: false,
    rippleT: 0,
    flickImpulseTimer: 0,
    coinMovedWithCard: false,

    // Experiment 2: Bus
    busVel: 0, // m/s
    busAccel: 0, // m/s^2
    busAction: 'idle' as 'idle' | 'start' | 'cruise' | 'brake',
    busActionTimer: 0,
    roadOffset: 0,
    wheelAngle: 0,
    passengerAngle: 0, // rad
    passengerOmega: 0,
    strapAngle: 0,
    strapOmega: 0,
    ballX: 0, // relative to bus center [-110, 110]
    ballVx: 0,
    ballRot: 0,
    skidAlpha: 0,

    // Experiment 3A: Carpet
    carpetPhase: 'idle' as 'idle' | 'beating',
    stickAngle: -0.9,
    stickSwingT: 0,
    carpetWaveAmp: 0,
    carpetWavePhase: 0,
    carpetDispX: 0,
    dust: [] as DustParticle[],

    // Experiment 3B: Umbrella
    umbrellaPhase: 'idle' as 'idle' | 'spinning' | 'stopped',
    umbrellaAngle: 0,
    umbrellaOmega: 0,
    umbrellaTimer: 0,
    droplets: [] as WaterDroplet[],
  });

  const initDustParticles = useCallback(() => {
    const arr: DustParticle[] = [];
    for (let i = 0; i < 82; i++) {
      const ox = (Math.random() - 0.5) * 18;
      const oy = (Math.random() - 0.5) * 190;
      arr.push({
        x: ox,
        y: oy,
        vx: 0,
        vy: 0,
        r: 1.8 + Math.random() * 2.4,
        detached: false,
        alpha: 0.78 + Math.random() * 0.22,
        origX: ox,
        origY: oy,
      });
    }
    simRef.current.dust = arr;
  }, []);

  const initDroplets = useCallback(() => {
    const arr: WaterDroplet[] = [];
    const count = 24;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      const radius = 92 + (i % 3) * 14;
      arr.push({
        angle,
        radius,
        detached: false,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
        origX: Math.cos(angle) * radius,
        origY: Math.sin(angle) * radius,
        trail: [],
        size: 3.5 + (i % 3) * 1.1,
      });
    }
    simRef.current.droplets = arr;
  }, []);

  const resetCurrentExperiment = useCallback(() => {
    const s = simRef.current;
    // Coin
    s.coinMode = 'idle';
    s.cardX = 0;
    s.cardVx = 0;
    s.cardRot = 0;
    s.coinX = 0;
    s.coinY = 0;
    s.coinVx = 0;
    s.coinVy = 0;
    s.coinLanded = false;
    s.rippleT = 0;
    s.flickImpulseTimer = 0;
    s.coinMovedWithCard = false;

    // Bus
    s.busVel = 0;
    s.busAccel = 0;
    s.busAction = 'idle';
    s.busActionTimer = 0;
    s.passengerAngle = 0;
    s.passengerOmega = 0;
    s.strapAngle = 0;
    s.strapOmega = 0;
    s.ballX = 0;
    s.ballVx = 0;
    s.ballRot = 0;
    s.skidAlpha = 0;
    setBusTargetAccel(0);

    // Carpet & Umbrella
    s.carpetPhase = 'idle';
    s.stickAngle = -0.9;
    s.stickSwingT = 0;
    s.carpetWaveAmp = 0;
    s.carpetWavePhase = 0;
    s.carpetDispX = 0;
    initDustParticles();

    s.umbrellaPhase = 'idle';
    s.umbrellaAngle = 0;
    s.umbrellaOmega = 0;
    s.umbrellaTimer = 0;
    initDroplets();

    setTelemetry({
      netForce: 0,
      accel: 0,
      velocity: 0,
      inertiaType: 'equilibrium',
      phaseText: 'ready',
    });
  }, [initDroplets, initDustParticles]);

  useEffect(() => {
    resetCurrentExperiment();
  }, [experiment, carpetSubMode, resetSignal, resetCurrentExperiment]);

  // Action Handlers
  const triggerCoinFlick = useCallback(() => {
    resetCurrentExperiment();
    const s = simRef.current;
    s.coinMode = 'flick';
    s.flickImpulseTimer = 0.25;
    // Card gets high horizontal velocity based on flickForce
    const speed = 280 + flickForce * 11;
    s.cardVx = speed;
    // Coin only gets dragged if friction is extremely high relative to flick speed
    const slipThreshold = frictionCoef * 65;
    if (flickForce < slipThreshold) {
      s.coinMovedWithCard = true;
      s.coinVx = speed * 0.65;
    } else {
      s.coinMovedWithCard = false;
      s.coinVx = frictionCoef * 14; // minuscule impulse
    }
  }, [flickForce, frictionCoef, resetCurrentExperiment]);

  const triggerCoinSlowPull = useCallback(() => {
    resetCurrentExperiment();
    const s = simRef.current;
    s.coinMode = 'pull';
    s.cardVx = 78;
    s.coinVx = 78;
    s.coinMovedWithCard = true;
  }, [resetCurrentExperiment]);

  const triggerBusStart = useCallback(() => {
    const s = simRef.current;
    s.busAction = 'start';
    s.busAccel = 5.5;
    s.busActionTimer = 2.4;
    setBusTargetAccel(5.5);
  }, []);

  const triggerBusCruise = useCallback(() => {
    const s = simRef.current;
    s.busAction = 'cruise';
    s.busAccel = 0;
    if (s.busVel < 8) s.busVel = 14;
    s.busActionTimer = 0;
    setBusTargetAccel(0);
  }, []);

  const triggerBusBrake = useCallback(() => {
    const s = simRef.current;
    if (s.busVel < 6) s.busVel = 18;
    s.busAction = 'brake';
    s.busAccel = -7.2;
    s.busActionTimer = 2.6;
    s.skidAlpha = 1;
    setBusTargetAccel(-7.2);
  }, []);

  const handleManualBusAccel = useCallback((val: number) => {
    setBusTargetAccel(val);
    const s = simRef.current;
    s.busAccel = val;
    s.busActionTimer = 0;
    if (val > 0.3) {
      s.busAction = 'start';
    } else if (val < -0.3) {
      s.busAction = 'brake';
      if (s.busVel < 5) s.busVel = 14;
    } else {
      s.busAction = 'cruise';
    }
  }, []);

  const triggerCarpetBeat = useCallback(() => {
    const s = simRef.current;
    if (s.dust.every((d) => d.detached)) {
      initDustParticles();
    }
    s.carpetPhase = 'beating';
    s.stickSwingT = 0.001;
    s.carpetWaveAmp = 18 + beatStrength * 0.38;
    s.carpetWavePhase = 0;
  }, [beatStrength, initDustParticles]);

  const triggerUmbrellaSpinStop = useCallback(() => {
    initDroplets();
    const s = simRef.current;
    s.umbrellaPhase = 'spinning';
    s.umbrellaOmega = umbrellaSpeed;
    s.umbrellaTimer = 0;
  }, [initDroplets, umbrellaSpeed]);

  // Keep refs to reactive values for animation loop
  const paramsRef = useRef({
    experiment,
    carpetSubMode,
    flickForce,
    frictionCoef,
    beatStrength,
    umbrellaSpeed,
    lang,
  });
  paramsRef.current = {
    experiment,
    carpetSubMode,
    flickForce,
    frictionCoef,
    beatStrength,
    umbrellaSpeed,
    lang,
  };

  // Main 60 FPS Canvas Simulation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastTelemetrySync = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.04);
      lastTime = now;

      const rect = container.getBoundingClientRect();
      const w = Math.max(320, rect.width);
      const h = Math.max(420, rect.height);
      const ctx = setupHiDPICanvas(canvas, w, h);
      if (!ctx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const { experiment: exp, carpetSubMode: cMode, lang: curLang } = paramsRef.current;
      const s = simRef.current;

      // Clear background with light scientific sky gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#f8fcff');
      bgGrad.addColorStop(1, '#eef7ff');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);
      drawScientificGrid(ctx, w, h, 36, 'rgba(2, 132, 199, 0.065)');

      let liveNetForce = 0;
      let liveAccel = 0;
      let liveVel = 0;
      let liveInertia: InertiaType = 'equilibrium';
      let livePhase = 'ready';

      const midY = 64 + (h - 64) * 0.5;

      // ================================================================
      // EXPERIMENT 1: COIN ON CARD TUMBLER
      // ================================================================
      if (exp === 'coin') {
        const cx = w * 0.45;
        const tableY = Math.max(330, Math.min(h - 65, Math.round(midY + 92)));
        const glassW = 128;
        const glassH = 158;
        const glassTopY = tableY - glassH;
        const cardW = 196;
        const cardH = 10;
        const coinR = 22;

        // Physics update
        if (s.coinMode === 'flick') {
          if (s.flickImpulseTimer > 0) {
            s.flickImpulseTimer = Math.max(0, s.flickImpulseTimer - dt);
          }
          s.cardX += s.cardVx * dt;
          if (s.cardX > glassW * 0.55) {
            s.cardRot += 1.6 * dt;
          }

          const cardLeftEdge = cx + s.cardX - cardW / 2;
          const coinCenterX = cx + s.coinX;
          const stillSupported =
            coinCenterX >= cardLeftEdge - 4 &&
            coinCenterX <= cx + s.cardX + cardW / 2 + 4 &&
            s.coinY <= 2;

          if (stillSupported && s.coinMovedWithCard) {
            s.coinX += s.coinVx * dt;
          } else if (stillSupported && !s.coinMovedWithCard) {
            s.coinX += s.coinVx * dt;
            s.coinVx *= 0.85;
          } else {
            // Drop under gravity
            s.coinVy += 980 * dt;
            s.coinY += s.coinVy * dt;
            s.coinX += s.coinVx * dt;

            const insideGlass =
              Math.abs(s.coinX) < glassW / 2 - coinR * 0.65;
            const floorLimit = insideGlass ? glassH - 20 : glassH + 6;
            if (s.coinY >= floorLimit) {
              s.coinY = floorLimit;
              if (Math.abs(s.coinVy) > 70) {
                s.coinVy = -s.coinVy * 0.28;
                s.rippleT = 0.01;
              } else {
                s.coinVy = 0;
                s.coinVx *= 0.85;
                s.coinLanded = true;
              }
            }
          }

          if (s.rippleT > 0) {
            s.rippleT = Math.min(1, s.rippleT + dt * 2.2);
          }

          liveNetForce = s.flickImpulseTimer > 0 ? paramsRef.current.flickForce : s.coinLanded ? 0 : 0.49;
          liveAccel = s.flickImpulseTimer > 0 ? liveNetForce / 0.05 : s.coinLanded ? 0 : 9.8;
          liveVel = s.coinLanded ? 0 : Math.hypot(s.coinVx, s.coinVy) / 100;
          liveInertia = 'rest';
          livePhase = 'flicked';
        } else if (s.coinMode === 'pull') {
          if (s.cardX < w * 0.34) {
            s.cardX += s.cardVx * dt;
            s.coinX += s.coinVx * dt;
            liveNetForce = Number((paramsRef.current.frictionCoef * 0.05 * 9.8 * 25).toFixed(1));
            liveAccel = 0.8;
            liveVel = 0.78;
            liveInertia = 'rest';
            livePhase = 'pulled';
          } else {
            liveNetForce = 0;
            liveAccel = 0;
            liveVel = 0;
            liveInertia = 'equilibrium';
            livePhase = 'pulled';
          }
        } else {
          liveNetForce = 0;
          liveAccel = 0;
          liveVel = 0;
          liveInertia = 'equilibrium';
          livePhase = 'ready';
        }

        // Draw Laboratory Table
        const tableGrad = ctx.createLinearGradient(0, tableY, 0, h);
        tableGrad.addColorStop(0, '#cbd5e1');
        tableGrad.addColorStop(0.12, '#e2e8f0');
        tableGrad.addColorStop(1, '#f1f5f9');
        ctx.fillStyle = tableGrad;
        ctx.fillRect(0, tableY, w, h - tableY);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, tableY);
        ctx.lineTo(w, tableY);
        ctx.stroke();

        // Dashed vertical inertia plumb-line
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(5, 150, 105, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, glassTopY - 82);
        ctx.lineTo(cx, tableY - 6);
        ctx.stroke();
        ctx.restore();

        // Subtle table shadow under glass
        ctx.fillStyle = 'rgba(15, 23, 42, 0.10)';
        ctx.beginPath();
        ctx.ellipse(cx, tableY + 4, glassW * 0.52, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Glass Tumbler Back Wall
        ctx.save();
        const glassPath = new Path2D();
        glassPath.moveTo(cx - glassW / 2, glassTopY);
        glassPath.lineTo(cx - glassW / 2 + 12, tableY - 2);
        glassPath.lineTo(cx + glassW / 2 - 12, tableY - 2);
        glassPath.lineTo(cx + glassW / 2, glassTopY);
        glassPath.closePath();

        const glassFill = ctx.createLinearGradient(cx - glassW / 2, 0, cx + glassW / 2, 0);
        glassFill.addColorStop(0, 'rgba(186, 230, 253, 0.42)');
        glassFill.addColorStop(0.3, 'rgba(255, 255, 255, 0.55)');
        glassFill.addColorStop(0.75, 'rgba(186, 230, 253, 0.25)');
        glassFill.addColorStop(1, 'rgba(125, 211, 252, 0.48)');
        ctx.fillStyle = glassFill;
        ctx.fill(glassPath);

        // Glass Base Thickness
        ctx.fillStyle = 'rgba(14, 165, 233, 0.22)';
        ctx.beginPath();
        ctx.moveTo(cx - glassW / 2 + 11, tableY - 14);
        ctx.lineTo(cx + glassW / 2 - 11, tableY - 14);
        ctx.lineTo(cx + glassW / 2 - 12, tableY - 2);
        ctx.lineTo(cx - glassW / 2 + 12, tableY - 2);
        ctx.closePath();
        ctx.fill();

        // Ripple on coin impact
        if (s.rippleT > 0 && s.rippleT < 1) {
          ctx.strokeStyle = `rgba(5, 150, 105, ${1 - s.rippleT})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(
            cx + s.coinX,
            tableY - 16,
            12 + s.rippleT * 36,
            4 + s.rippleT * 8,
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
        }
        ctx.restore();

        // Draw Coin (behind front glass reflection if inside glass)
        const coinDrawX = cx + s.coinX;
        const coinDrawY = glassTopY - cardH - 8 + s.coinY;

        ctx.save();
        // Metallic coin body
        const coinGrad = ctx.createLinearGradient(
          coinDrawX - coinR,
          coinDrawY - 7,
          coinDrawX + coinR,
          coinDrawY + 7
        );
        coinGrad.addColorStop(0, '#b45309');
        coinGrad.addColorStop(0.35, '#fbbf24');
        coinGrad.addColorStop(0.65, '#f59e0b');
        coinGrad.addColorStop(1, '#92400e');

        // Coin rim thickness
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.ellipse(coinDrawX, coinDrawY + 4, coinR, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = coinGrad;
        ctx.beginPath();
        ctx.ellipse(coinDrawX, coinDrawY, coinR, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Inner coin highlight
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(coinDrawX, coinDrawY, coinR - 5, 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Front glass specular lines & rim
        ctx.save();
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx - glassW / 2, glassTopY);
        ctx.lineTo(cx - glassW / 2 + 12, tableY - 2);
        ctx.lineTo(cx + glassW / 2 - 12, tableY - 2);
        ctx.lineTo(cx + glassW / 2, glassTopY);
        ctx.stroke();

        // Top oval rim
        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, glassTopY, glassW / 2, 7, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Specular streak
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - glassW / 2 + 14, glassTopY + 18);
        ctx.lineTo(cx - glassW / 2 + 22, tableY - 24);
        ctx.stroke();
        ctx.restore();

        // Draw Stiff Card
        ctx.save();
        ctx.translate(cx + s.cardX, glassTopY - cardH / 2);
        ctx.rotate(s.cardRot);
        ctx.shadowColor = 'rgba(2, 6, 23, 0.14)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = '#ffffff';
        roundRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 3);
        ctx.fill();
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();

        // Force Vector Overlays
        if (s.coinMode === 'idle') {
          drawVectorArrow(
            ctx,
            coinDrawX,
            coinDrawY - 12,
            coinDrawX,
            coinDrawY - 62,
            '#0284c7',
            2.6,
            9,
            'N',
            { dx: 18, dy: 0 }
          );
          drawVectorArrow(
            ctx,
            coinDrawX,
            coinDrawY + 10,
            coinDrawX,
            coinDrawY + 60,
            '#e11d48',
            2.6,
            9,
            'mg',
            { dx: 20, dy: 4 }
          );
        } else if (s.coinMode === 'flick') {
          if (s.flickImpulseTimer > 0) {
            drawVectorArrow(
              ctx,
              cx + s.cardX - cardW / 2 - 64,
              glassTopY - cardH / 2,
              cx + s.cardX - cardW / 2 - 4,
              glassTopY - cardH / 2,
              '#059669',
              3.5,
              11,
              curLang === 'bn' ? 'F_টোকা' : 'F_flick',
              { dx: -6, dy: -18 }
            );
          }
          if (!s.coinLanded) {
            drawVectorArrow(
              ctx,
              coinDrawX,
              coinDrawY + 10,
              coinDrawX,
              coinDrawY + 56,
              '#e11d48',
              2.6,
              9,
              'mg',
              { dx: 20, dy: 4 }
            );
          }
        } else if (s.coinMode === 'pull') {
          drawVectorArrow(
            ctx,
            cx + s.cardX + cardW / 2 + 4,
            glassTopY - cardH / 2,
            cx + s.cardX + cardW / 2 + 62,
            glassTopY - cardH / 2,
            '#0284c7',
            3,
            10,
            curLang === 'bn' ? 'ধীরে টান' : 'Slow Pull',
            { dx: 0, dy: -18 }
          );
          drawVectorArrow(
            ctx,
            coinDrawX,
            coinDrawY - 14,
            coinDrawX + 54,
            coinDrawY - 14,
            '#d97706',
            2.6,
            9,
            'f_s',
            { dx: 0, dy: -16 }
          );
        }

        // Top Stage Callout Caption
        ctx.save();
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 15px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          curLang === 'bn'
            ? 'স্থিতি জড়তা: কার্ড ও মুদ্রা পরীক্ষা'
            : 'Inertia of Rest: Coin-on-Card Tumbler Experiment',
          22,
          32
        );
        ctx.fillStyle = '#475569';
        ctx.font = '500 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          curLang === 'bn'
            ? 'দ্রুত টোকায় অনুভূমিক ঘর্ষণের সময় অতি অল্প → মুদ্রা স্থির থেকে সোজা গ্লাসে পড়ে'
            : 'Short impulse contact leaves coin horizontal velocity ≈ 0 → coin drops vertically into glass',
          22,
          52
        );
        ctx.restore();
      }

      // ================================================================
      // EXPERIMENT 2: PASSENGER BUS & INERTIA SIMULATOR
      // ================================================================
      else if (exp === 'bus') {
        // Physics update
        if (s.busActionTimer > 0) {
          s.busActionTimer = Math.max(0, s.busActionTimer - dt);
          if (s.busActionTimer === 0) {
            if (s.busAction === 'start') {
              s.busAction = 'cruise';
              s.busAccel = 0;
              setBusTargetAccel(0);
            } else if (s.busAction === 'brake') {
              s.busAccel = 0;
              setBusTargetAccel(0);
              if (s.busVel <= 0.1) s.busAction = 'idle';
            }
          }
        }

        s.busVel += s.busAccel * dt;
        if (s.busVel < 0) {
          s.busVel = 0;
          if (s.busAccel < 0) {
            s.busAccel = 0;
            s.busAction = 'idle';
            setBusTargetAccel(0);
          }
        }
        if (s.busVel > 28) {
          s.busVel = 28;
          if (s.busAccel > 0) {
            s.busAccel = 0;
            s.busAction = 'cruise';
            setBusTargetAccel(0);
          }
        }

        const effectiveAccel =
          s.busVel === 0 && s.busAccel < 0
            ? 0
            : s.busVel === 28 && s.busAccel > 0
            ? 0
            : s.busAccel;

        s.roadOffset = (s.roadOffset + s.busVel * 26 * dt) % 140;
        s.wheelAngle += (s.busVel * 26 * dt) / 28;
        s.skidAlpha = Math.max(0, s.skidAlpha - dt * 0.5);

        // Passenger & Strap pendulum ODE driven by pseudo-force -a_bus
        const kP = 28;
        const dampP = 6.2;
        const targetAngle = Math.max(-0.46, Math.min(0.46, -effectiveAccel * 0.055));
        const alphaP = kP * (targetAngle - s.passengerAngle) - dampP * s.passengerOmega;
        s.passengerOmega += alphaP * dt;
        s.passengerAngle += s.passengerOmega * dt;

        const targetStrap = Math.max(-0.62, Math.min(0.62, -effectiveAccel * 0.075));
        const alphaS = 38 * (targetStrap - s.strapAngle) - 4.8 * s.strapOmega;
        s.strapOmega += alphaS * dt;
        s.strapAngle += s.strapOmega * dt;

        // Floor ball relative physics: a_rel = -a_bus
        s.ballVx += -effectiveAccel * 26 * dt;
        s.ballVx *= 0.992; // tiny rolling resistance
        s.ballX += s.ballVx * dt;
        const maxBallX = 148;
        if (s.ballX < -maxBallX) {
          s.ballX = -maxBallX;
          s.ballVx = -s.ballVx * 0.35;
        } else if (s.ballX > maxBallX) {
          s.ballX = maxBallX;
          s.ballVx = -s.ballVx * 0.35;
        }
        s.ballRot += (s.ballVx * dt) / 13;

        // Telemetry values (bus mass ~ 4000 kg)
        liveNetForce = effectiveAccel * 4000;
        liveAccel = effectiveAccel;
        liveVel = s.busVel;
        if (effectiveAccel > 0.3) {
          liveInertia = 'rest';
          livePhase = 'busAccel';
        } else if (effectiveAccel < -0.3) {
          liveInertia = 'motion';
          livePhase = 'busBrake';
        } else if (s.busVel > 0.5) {
          liveInertia = 'equilibrium';
          livePhase = 'busCruise';
        } else {
          liveInertia = 'equilibrium';
          livePhase = 'ready';
        }

        // Draw Sky Clouds & Distant Scenery
        const roadY = Math.max(345, Math.min(h - 75, Math.round(midY + 94)));
        ctx.save();
        for (let i = -1; i < Math.ceil(w / 140) + 2; i++) {
          const px = i * 140 - s.roadOffset;
          // Lamp post
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(px + 40, roadY);
          ctx.lineTo(px + 40, roadY - 190);
          ctx.lineTo(px + 65, roadY - 190);
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.ellipse(px + 65, roadY - 187, 8, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Draw Asphalt Road
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, roadY, w, h - roadY);
        ctx.fillStyle = '#475569';
        ctx.fillRect(0, roadY, w, 6);

        // Moving road dashes
        ctx.fillStyle = '#f8fafc';
        for (let i = -1; i < Math.ceil(w / 140) + 2; i++) {
          const dx = i * 140 - s.roadOffset;
          roundRectPath(ctx, dx, roadY + 28, 62, 6, 3);
          ctx.fill();
        }

        // Bus Geometry
        const busW = Math.min(440, w * 0.72);
        const busH = 166;
        const busX = (w - busW) / 2;
        const busBottomY = roadY - 22;
        const busTopY = busBottomY - busH;

        // Tire skid marks on hard braking
        if (s.skidAlpha > 0.02 && s.busVel > 0.5) {
          ctx.fillStyle = `rgba(15, 23, 42, ${s.skidAlpha * 0.55})`;
          ctx.fillRect(busX - 65, roadY - 2, 140, 5);
          ctx.fillRect(busX + busW - 140, roadY - 2, 110, 5);
        }

        // Bus shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.beginPath();
        ctx.ellipse(busX + busW / 2, roadY + 4, busW * 0.48, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bus Outer Chassis
        ctx.save();
        ctx.fillStyle = '#ffffff';
        roundRectPath(ctx, busX, busTopY, busW, busH, 20);
        ctx.fill();
        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Lower sky-blue livery band
        ctx.save();
        roundRectPath(ctx, busX, busTopY, busW, busH, 20);
        ctx.clip();
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(busX, busBottomY - 34, busW, 34);
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(busX, busTopY, busW, 18);

        // Cutaway interior backdrop
        ctx.fillStyle = '#f0f9ff';
        roundRectPath(ctx, busX + 18, busTopY + 24, busW - 58, busH - 60, 10);
        ctx.fill();
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Overhead grab rail inside bus
        const railY = busTopY + 38;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(busX + 30, railY);
        ctx.lineTo(busX + busW - 52, railY);
        ctx.stroke();

        // Bus interior floor
        const floorY = busBottomY - 36;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(busX + 18, floorY);
        ctx.lineTo(busX + busW - 40, floorY);
        ctx.stroke();

        // Draw 3 Standing Passengers & Swinging Overhead Straps
        const passengerOffsets = [-0.28, 0, 0.26];
        const busInnerCenterX = busX + (busW - 22) / 2;
        passengerOffsets.forEach((rel, idx) => {
          const px = busInnerCenterX + rel * (busW - 110);

          // Swinging Overhead Strap
          ctx.save();
          ctx.translate(px + 14, railY);
          ctx.rotate(s.strapAngle);
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, 22);
          ctx.stroke();
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 27, 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Articulated Standing Passenger (pivoting from feet on bus floor)
          ctx.save();
          ctx.translate(px, floorY);
          // Legs stay planted slightly while upper body tilts
          ctx.rotate(s.passengerAngle);

          // Legs
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-5, 0);
          ctx.lineTo(-3, -34);
          ctx.moveTo(5, 0);
          ctx.lineTo(3, -34);
          ctx.stroke();

          // Torso
          const shirtColors = ['#0284c7', '#059669', '#6366f1'];
          ctx.fillStyle = shirtColors[idx % 3];
          roundRectPath(ctx, -9, -68, 18, 36, 7);
          ctx.fill();

          // Raised arm holding toward strap
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(6, -60);
          ctx.lineTo(13, -78);
          ctx.stroke();

          // Head
          ctx.fillStyle = '#fde68a';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, -79, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.restore();
        });

        // Smooth Rolling Ball on Bus Floor
        const scaledBallX =
          busInnerCenterX + (s.ballX / 150) * ((busW - 96) / 2);
        const ballR = 11;
        ctx.save();
        ctx.translate(scaledBallX, floorY - ballR - 1);
        ctx.rotate(s.ballRot);
        const bGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, ballR);
        bGrad.addColorStop(0, '#fb7185');
        bGrad.addColorStop(1, '#be123c');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(0, 0, ballR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#881337';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Rotation stripe
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-ballR + 3, 0);
        ctx.lineTo(ballR - 3, 0);
        ctx.stroke();
        ctx.restore();

        // Driver Cab Windshield (right side)
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.moveTo(busX + busW - 34, busTopY + 24);
        ctx.lineTo(busX + busW - 6, busTopY + 24);
        ctx.lineTo(busX + busW - 2, busTopY + 86);
        ctx.lineTo(busX + busW - 34, busTopY + 86);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Brake Lights (left rear) & Headlights (right front)
        const braking = effectiveAccel < -0.5;
        ctx.fillStyle = braking ? '#ef4444' : '#fca5a5';
        ctx.fillRect(busX, busBottomY - 26, 8, 16);
        if (braking) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
          ctx.beginPath();
          ctx.arc(busX, busBottomY - 18, 22, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(busX + busW - 8, busBottomY - 24, 8, 12);

        ctx.restore(); // end clip
        ctx.restore();

        // Bus Wheels
        const wheelPositions = [busX + 78, busX + busW - 82];
        wheelPositions.forEach((wx) => {
          ctx.save();
          ctx.translate(wx, roadY - 24);
          ctx.rotate(s.wheelAngle);
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(0, 0, 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          // Spokes
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 2.5;
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
            ctx.lineTo(-Math.cos(a) * 11, -Math.sin(a) * 11);
            ctx.stroke();
          }
          ctx.restore();
        });

        // Velocity & Acceleration Vector Arrows above Bus
        if (s.busVel > 0.3) {
          const vLen = Math.min(130, 32 + s.busVel * 3.8);
          drawVectorArrow(
            ctx,
            busX + busW / 2 - vLen / 2,
            busTopY - 38,
            busX + busW / 2 + vLen / 2,
            busTopY - 38,
            '#0284c7',
            3.2,
            10,
            `v = ${s.busVel.toFixed(1)} m/s`,
            { dy: -16 }
          );
        }

        if (Math.abs(effectiveAccel) > 0.3) {
          const aLen = Math.min(115, 28 + Math.abs(effectiveAccel) * 11);
          const dir = Math.sign(effectiveAccel);
          drawVectorArrow(
            ctx,
            busX + busW / 2,
            busTopY - 14,
            busX + busW / 2 + dir * aLen,
            busTopY - 14,
            dir > 0 ? '#059669' : '#e11d48',
            3.2,
            10,
            `a = ${effectiveAccel > 0 ? '+' : ''}${effectiveAccel.toFixed(1)} m/s²`,
            { dy: -15 }
          );
        }

        // Caption
        ctx.save();
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 15px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          curLang === 'bn'
            ? 'চলন্ত বাস ও যাত্রী: স্থিতি জড়তা বনাম গতি জড়তা'
            : 'Passenger Bus Simulator: Inertia of Rest vs Inertia of Motion',
          22,
          32
        );
        ctx.fillStyle = '#475569';
        ctx.font = '500 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          curLang === 'bn'
            ? 'ত্বরণ (+a) হলে যাত্রী পেছনে হেলে পড়ে · সমবেগে (a=0) সোজা দাঁড়ায় · ব্রেকে (-a) সামনে ঝুঁকে পড়ে'
            : 'Acceleration (+a) leans passengers back · Uniform Cruise (a=0) stands upright · Braking (-a) lurches forward',
          22,
          52
        );
        ctx.restore();
      }

      // ================================================================
      // EXPERIMENT 3: DUSTY CARPET BEAT OR WET UMBRELLA SPIN
      // ================================================================
      else if (exp === 'carpet') {
        if (cMode === 'carpet') {
          const cx = w * 0.52;
          const carpetH = Math.min(235, h * 0.44);
          const barY = Math.max(84, Math.min(h - carpetH - 68, Math.round(midY - carpetH * 0.52)));

          // Physics update for stick swing & carpet wave
          if (s.stickSwingT > 0) {
            s.stickSwingT += dt * 3.8;
            if (s.stickSwingT < 0.5) {
              // Swing forward toward carpet
              const p = s.stickSwingT / 0.5;
              s.stickAngle = -0.95 + p * 1.15;
            } else if (s.stickSwingT < 1.0) {
              // Impact moment at 0.5!
              if (s.carpetDispX === 0) {
                s.carpetDispX = -(24 + paramsRef.current.beatStrength * 0.35);
                // Detach dust particles right where they were (v_x ≈ 0 -> Inertia of Rest!)
                s.dust.forEach((d) => {
                  if (!d.detached && Math.random() < 0.72) {
                    d.detached = true;
                    d.vx = (Math.random() - 0.3) * 14; // stays nearly at original X
                    d.vy = -8 + Math.random() * 18;
                  }
                });
              }
              const p = (s.stickSwingT - 0.5) / 0.5;
              s.stickAngle = 0.2 - p * 1.15;
            } else {
              s.stickSwingT = 0;
              s.stickAngle = -0.95;
            }
          }

          // Damped elastic recovery of carpet
          s.carpetDispX *= Math.pow(0.06, dt);
          if (Math.abs(s.carpetDispX) < 0.3) s.carpetDispX = 0;
          s.carpetWaveAmp *= Math.pow(0.15, dt);
          s.carpetWavePhase += dt * 22;

          // Update dust particles
          let anyDetached = false;
          s.dust.forEach((d) => {
            if (d.detached) {
              anyDetached = true;
              d.vy += 175 * dt; // gentle gravity with air drag
              d.vy *= 0.985;
              d.vx *= 0.97;
              d.x += d.vx * dt;
              d.y += d.vy * dt;
              if (barY + carpetH / 2 + d.y > h - 22) {
                d.y = h - 22 - (barY + carpetH / 2);
                d.vy = 0;
                d.vx = 0;
                d.alpha = Math.max(0.25, d.alpha - dt * 0.15);
              }
            }
          });

          liveNetForce = Math.abs(s.carpetDispX) > 2 ? paramsRef.current.beatStrength * 1.1 : 0;
          liveAccel = Math.abs(s.carpetDispX) > 2 ? liveNetForce / 3.5 : 0;
          liveVel = Math.abs(s.carpetDispX) * 0.15;
          liveInertia = anyDetached ? 'rest' : 'equilibrium';
          livePhase = anyDetached ? 'carpetBeaten' : 'ready';

          // Draw Hanging Rod Stand
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - 120, barY);
          ctx.lineTo(cx + 120, barY);
          ctx.stroke();

          // Dashed reference line showing carpet rest plane
          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = 'rgba(5, 150, 105, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx, barY);
          ctx.lineTo(cx, barY + carpetH + 50);
          ctx.stroke();
          ctx.restore();

          // Draw Flexible Hanging Carpet (side profile with traveling wave)
          ctx.save();
          ctx.lineWidth = 14;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#0369a1';
          ctx.beginPath();
          const steps = 28;
          for (let i = 0; i <= steps; i++) {
            const frac = i / steps;
            const y = barY + frac * carpetH;
            const belly = Math.sin(frac * Math.PI);
            const wave =
              s.carpetDispX * belly +
              Math.sin(frac * Math.PI * 2.5 - s.carpetWavePhase) *
                s.carpetWaveAmp *
                0.35 *
                belly;
            const x = cx + wave;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          // Carpet decorative weave highlight
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#38bdf8';
          ctx.stroke();
          ctx.restore();

          // Draw Dust Particles (detached ones linger near cx!)
          s.dust.forEach((d) => {
            const frac = (d.origY + carpetH / 2) / carpetH;
            const belly = Math.sin(Math.max(0, Math.min(1, frac)) * Math.PI);
            const wave =
              s.carpetDispX * belly +
              Math.sin(frac * Math.PI * 2.5 - s.carpetWavePhase) *
                s.carpetWaveAmp *
                0.35 *
                belly;
            const drawX = d.detached ? cx + d.x + 8 : cx + wave + d.origX * 0.4;
            const drawY = d.detached
              ? barY + carpetH / 2 + d.y
              : barY + carpetH / 2 + d.origY;

            ctx.fillStyle = d.detached
              ? `rgba(180, 83, 9, ${d.alpha})`
              : `rgba(120, 53, 15, ${d.alpha * 0.85})`;
            ctx.beginPath();
            ctx.arc(drawX, drawY, d.r, 0, Math.PI * 2);
            ctx.fill();
          });

          // Draw Wooden Beater Stick on right side
          ctx.save();
          const pivotX = cx + 115;
          const pivotY = barY + carpetH * 0.72;
          ctx.translate(pivotX, pivotY);
          ctx.rotate(s.stickAngle);
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-104, -55);
          ctx.stroke();
          // Paddle head
          ctx.fillStyle = '#d97706';
          ctx.beginPath();
          ctx.ellipse(-108, -57, 18, 10, -0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();

          // Vector annotations
          if (Math.abs(s.carpetDispX) > 4) {
            drawVectorArrow(
              ctx,
              cx + s.carpetDispX,
              barY + carpetH * 0.5,
              cx + s.carpetDispX - 75,
              barY + carpetH * 0.5,
              '#0284c7',
              3,
              10,
              curLang === 'bn' ? 'কার্পেটের বেগ' : 'Carpet Impulse',
              { dx: -10, dy: -18 }
            );
            drawVectorArrow(
              ctx,
              cx + 16,
              barY + carpetH * 0.45,
              cx + 16,
              barY + carpetH * 0.45 + 54,
              '#d97706',
              2.5,
              9,
              curLang === 'bn' ? 'ধূলিকণা (vₓ≈0)' : 'Dust (vₓ≈0)',
              { dx: 52, dy: 0 }
            );
          }

          ctx.save();
          ctx.fillStyle = '#0f172a';
          ctx.font = '700 15px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
          ctx.fillText(
            curLang === 'bn'
              ? 'স্থিতি জড়তা: কার্পেট ঝাড়লে ধূলিকণা ঝরে পড়া'
              : 'Inertia of Rest: Beating Dust Out of a Hanging Carpet',
            22,
            32
          );
          ctx.fillStyle = '#475569';
          ctx.font = '500 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
          ctx.fillText(
            curLang === 'bn'
              ? 'লাঠির আঘাতে কার্পেট পেছনে সরে যায়, কিন্তু ধূলিকণা স্থিতি জড়তায় শূন্যে থেকে নিচে পড়ে'
              : 'Beater drives fabric backward while dust remains suspended in place before falling under gravity',
            22,
            52
          );
          ctx.restore();
        } else {
          // EXPERIMENT 3B: WET UMBRELLA SPIN (TANGENTIAL INERTIA OF MOTION)
          const cx = w * 0.5;
          const umbR = Math.min(w * 0.26, h * 0.25, 138);
          const cy = Math.max(umbR + 76, Math.min(h - umbR - 28, Math.round(midY)));

          if (s.umbrellaPhase === 'spinning') {
            s.umbrellaTimer += dt;
            s.umbrellaAngle += s.umbrellaOmega * dt;

            // After 1.15s, abruptly brake umbrella to launch droplets tangentially!
            if (s.umbrellaTimer > 1.05) {
              s.umbrellaPhase = 'stopped';
              const omegaAtStop = s.umbrellaOmega;
              s.droplets.forEach((d) => {
                if (!d.detached) {
                  d.detached = true;
                  const worldAng = d.angle + s.umbrellaAngle;
                  const rScaled = (d.radius / 120) * umbR;
                  d.x = Math.cos(worldAng) * rScaled;
                  d.y = Math.sin(worldAng) * rScaled;
                  d.origX = d.x;
                  d.origY = d.y;
                  // Pure tangential velocity v = omega * r perpendicular to radius!
                  const speed = omegaAtStop * rScaled * 0.36;
                  d.vx = -Math.sin(worldAng) * speed;
                  d.vy = Math.cos(worldAng) * speed;
                  d.trail = [{ x: d.x, y: d.y }];
                }
              });
            }
          } else if (s.umbrellaPhase === 'stopped') {
            s.umbrellaOmega *= Math.pow(0.015, dt);
            s.umbrellaAngle += s.umbrellaOmega * dt;
            s.droplets.forEach((d) => {
              if (d.detached) {
                d.x += d.vx * dt;
                d.y += d.vy * dt;
                d.trail.push({ x: d.x, y: d.y });
                if (d.trail.length > 22) d.trail.shift();
              }
            });
          }

          liveVel = s.umbrellaOmega * 0.45;
          liveAccel =
            s.umbrellaPhase === 'spinning'
              ? s.umbrellaOmega * s.umbrellaOmega * 0.45
              : 0;
          liveNetForce = liveAccel * 0.2;
          liveInertia =
            s.umbrellaPhase === 'stopped'
              ? 'motion'
              : s.umbrellaPhase === 'spinning'
              ? 'motion'
              : 'equilibrium';
          livePhase =
            s.umbrellaPhase === 'idle' ? 'ready' : 'umbrellaSpun';

          // Draw Umbrella Canopy (top-down 8 alternating panels)
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(s.umbrellaAngle);
          const panels = 8;
          for (let i = 0; i < panels; i++) {
            const a1 = (i * Math.PI * 2) / panels;
            const a2 = ((i + 1) * Math.PI * 2) / panels;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, umbR, a1, a2);
            ctx.closePath();
            ctx.fillStyle = i % 2 === 0 ? '#0284c7' : '#e0f2fe';
            ctx.fill();
            ctx.strokeStyle = '#0369a1';
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
          // Center ferrule cap
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Draw Water Droplets & Tangential Velocity Trails
          s.droplets.forEach((d, idx) => {
            if (!d.detached) {
              const worldAng = d.angle + s.umbrellaAngle;
              const rScaled = (d.radius / 120) * umbR;
              const dx = cx + Math.cos(worldAng) * rScaled;
              const dy = cy + Math.sin(worldAng) * rScaled;
              ctx.fillStyle = '#0ea5e9';
              ctx.beginPath();
              ctx.arc(dx, dy, d.size, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(dx - 1, dy - 1, d.size * 0.35, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // Straight tangential trajectory line
              if (d.trail.length > 1) {
                ctx.strokeStyle = 'rgba(5, 150, 105, 0.55)';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                d.trail.forEach((pt, i) => {
                  if (i === 0) ctx.moveTo(cx + pt.x, cy + pt.y);
                  else ctx.lineTo(cx + pt.x, cy + pt.y);
                });
                ctx.stroke();
              }
              const dx = cx + d.x;
              const dy = cy + d.y;
              ctx.fillStyle = '#0284c7';
              ctx.beginPath();
              ctx.arc(dx, dy, d.size, 0, Math.PI * 2);
              ctx.fill();

              // Draw clear tangential vector arrow on every 6th droplet
              if (idx % 6 === 0 && Math.hypot(d.x, d.y) < Math.min(w, h) * 0.45) {
                const vNorm = Math.hypot(d.vx, d.vy) || 1;
                drawVectorArrow(
                  ctx,
                  dx,
                  dy,
                  dx + (d.vx / vNorm) * 42,
                  dy + (d.vy / vNorm) * 42,
                  '#059669',
                  2.2,
                  8,
                  'v_t'
                );
              }
            }
          });

          ctx.save();
          ctx.fillStyle = '#0f172a';
          ctx.font = '700 15px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
          ctx.fillText(
            curLang === 'bn'
              ? 'গতি জড়তা: ভেজা ছাতা ঘুরিয়ে থামালে পানির ফোঁটা স্পর্শক বরাবর ছিটকে যাওয়া'
              : 'Inertia of Motion: Wet Umbrella Droplets Flinging Off Tangentially',
            22,
            32
          );
          ctx.fillStyle = '#475569';
          ctx.font = '500 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
          ctx.fillText(
            curLang === 'bn'
              ? 'কেন্দ্রমুখী আকর্ষণ ছিন্ন হলে ফোঁটাগুলো গতি জড়তার কারণে স্পর্শক (v_t) বরাবর সরলপথে ছুটে যায়'
              : 'Once surface adhesion breaks, droplets continue in straight tangential paths (v_t) by Newton’s 1st Law',
            22,
            52
          );
          ctx.restore();
        }
      }

      // Throttle React telemetry panel updates (~15 Hz) for silky 60 FPS canvas
      if (now - lastTelemetrySync > 65) {
        lastTelemetrySync = now;
        setTelemetry({
          netForce: liveNetForce,
          accel: liveAccel,
          velocity: liveVel,
          inertiaType: liveInertia,
          phaseText: livePhase,
        });
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Observation prose based on current phase
  const getObservationText = () => {
    if (experiment === 'coin') {
      if (telemetry.phaseText === 'flicked') return t.m1CoinFlicked;
      if (telemetry.phaseText === 'pulled') return t.m1CoinPulled;
      return t.m1CoinReady;
    }
    if (experiment === 'bus') {
      if (telemetry.phaseText === 'busAccel') return t.m1BusAccelObs;
      if (telemetry.phaseText === 'busBrake') return t.m1BusBrakeObs;
      if (telemetry.phaseText === 'busCruise') return t.m1BusCruiseObs;
      return t.m1BusReady;
    }
    if (carpetSubMode === 'carpet') {
      return telemetry.phaseText === 'carpetBeaten'
        ? t.m1CarpetBeaten
        : t.m1CarpetReady;
    }
    return telemetry.phaseText === 'umbrellaSpun'
      ? t.m1UmbrellaSpun
      : t.m1UmbrellaReady;
  };

  const inertiaStatusMeta =
    telemetry.inertiaType === 'rest'
      ? {
          label: t.m1RestInertia,
          bg: 'bg-amber-50 border-amber-300 text-amber-900',
          icon: <Flame className="w-4 h-4 text-amber-600 shrink-0" />,
        }
      : telemetry.inertiaType === 'motion'
      ? {
          label: t.m1MotionInertia,
          bg: 'bg-rose-50 border-rose-300 text-rose-900',
          icon: <OctagonAlert className="w-4 h-4 text-rose-600 shrink-0" />,
        }
      : {
          label: t.m1Equilibrium,
          bg: 'bg-emerald-50 border-emerald-300 text-emerald-900',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />,
        };

  return (
    <div className="flex flex-col lg:flex-row gap-4 w-full min-h-[calc(100vh-88px)]">
      {/* LEFT VERTICAL SIDEBAR (Fixed 340px on xl) */}
      <aside className="w-full lg:w-[310px] xl:w-[340px] shrink-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm p-4 flex flex-col gap-4 studio-scroll lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-sky-100">
          <h2 className="text-sm font-bold text-slate-950">{t.controlsTitle}</h2>
          <span className="text-xs font-medium text-sky-700">
            {lang === 'bn' ? 'মডিউল ১' : 'Module 1'}
          </span>
        </div>

        {/* Experiment Selector */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600">{t.m1ExpLabel}</div>
          <div className="grid grid-cols-1 gap-2">
            {[
              {
                id: 'coin' as InertiaExperiment,
                title: t.m1ExpCoin,
                sub: t.m1ExpCoinSub,
                icon: <Coins className="w-4 h-4 shrink-0" />,
              },
              {
                id: 'bus' as InertiaExperiment,
                title: t.m1ExpBus,
                sub: t.m1ExpBusSub,
                icon: <Bus className="w-4 h-4 shrink-0" />,
              },
              {
                id: 'carpet' as InertiaExperiment,
                title: t.m1ExpCarpet,
                sub: t.m1ExpCarpetSub,
                icon: <Wind className="w-4 h-4 shrink-0" />,
              },
            ].map((item) => {
              const active = experiment === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setExperiment(item.id)}
                  className={`text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 cursor-pointer ${
                    active
                      ? 'bg-sky-50 border-sky-400 text-slate-950 shadow-xs'
                      : 'bg-white border-sky-100 text-slate-700 hover:border-sky-300 hover:bg-sky-50/40'
                  }`}
                >
                  <div
                    className={`mt-0.5 p-1.5 rounded-lg ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold leading-snug">
                      {item.title}
                    </div>
                    <div className="text-[11.5px] text-slate-600 leading-tight mt-0.5">
                      {item.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Context-Specific Controls */}
        <div className="pt-2 border-t border-sky-100 space-y-4">
          {experiment === 'coin' && (
            <>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={triggerCoinFlick}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{t.m1FlickCard}</span>
                </button>
                <button
                  type="button"
                  onClick={triggerCoinSlowPull}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>{t.m1SlowPull}</span>
                </button>
              </div>

              <ProgressiveSlider
                label={t.m1ImpulseForce}
                value={flickForce}
                min={10}
                max={100}
                step={2}
                unit="N"
                onChange={setFlickForce}
              />

              <ProgressiveSlider
                label={t.m1FrictionCoef}
                value={frictionCoef}
                min={0.05}
                max={0.85}
                step={0.01}
                displayValue={frictionCoef.toFixed(2)}
                onChange={setFrictionCoef}
              />
            </>
          )}

          {experiment === 'bus' && (
            <>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={triggerBusStart}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>{t.m1BusStart}</span>
                </button>
                <button
                  type="button"
                  onClick={triggerBusCruise}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Gauge className="w-4 h-4" />
                  <span>{t.m1BusCruise}</span>
                </button>
                <button
                  type="button"
                  onClick={triggerBusBrake}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <OctagonAlert className="w-4 h-4" />
                  <span>{t.m1BusBrake}</span>
                </button>
              </div>

              <ProgressiveSlider
                label={t.m1BusAccelSlider}
                value={busTargetAccel}
                min={-8}
                max={8}
                step={0.5}
                displayValue={`${busTargetAccel > 0 ? '+' : ''}${busTargetAccel.toFixed(1)} m/s²`}
                onChange={handleManualBusAccel}
                ticks={[
                  { value: -7, label: '-7 (Brake)' },
                  { value: 0, label: '0 (Cruise)' },
                  { value: 7, label: '+7 (Start)' },
                ]}
              />
            </>
          )}

          {experiment === 'carpet' && (
            <>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-sky-100/80 border border-sky-200 rounded-xl">
                <button
                  type="button"
                  onClick={() => setCarpetSubMode('carpet')}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                    carpetSubMode === 'carpet'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <Wind className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {lang === 'bn' ? 'কার্পেট ঝাড়া' : 'Carpet'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCarpetSubMode('umbrella')}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                    carpetSubMode === 'umbrella'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <Umbrella className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {lang === 'bn' ? 'ভেজা ছাতা' : 'Umbrella'}
                  </span>
                </button>
              </div>

              {carpetSubMode === 'carpet' ? (
                <>
                  <button
                    type="button"
                    onClick={triggerCarpetBeat}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{t.m1BeatCarpet}</span>
                  </button>
                  <ProgressiveSlider
                    label={t.m1BeatStrength}
                    value={beatStrength}
                    min={30}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={setBeatStrength}
                  />
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={triggerUmbrellaSpinStop}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Umbrella className="w-4 h-4" />
                    <span>{t.m1SpinStopUmbrella}</span>
                  </button>
                  <ProgressiveSlider
                    label={t.m1SpinSpeed}
                    value={umbrellaSpeed}
                    min={5}
                    max={18}
                    step={0.5}
                    unit="rad/s"
                    onChange={setUmbrellaSpeed}
                  />
                </>
              )}
            </>
          )}

          <button
            type="button"
            onClick={resetCurrentExperiment}
            className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.m1ResetExp}</span>
          </button>
        </div>
      </aside>

      {/* CENTER CANVAS STAGE (Flexible width, 60 FPS Retina HTML5 Canvas) */}
      <section className="flex-1 min-w-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
        <div
          ref={containerRef}
          className="relative flex-1 w-full min-h-[440px] lg:min-h-[540px]"
        >
          <canvas
            ref={canvasRef}
            onClick={() => {
              if (experiment === 'coin') triggerCoinFlick();
              else if (experiment === 'carpet' && carpetSubMode === 'carpet')
                triggerCarpetBeat();
              else if (experiment === 'carpet' && carpetSubMode === 'umbrella')
                triggerUmbrellaSpinStop();
            }}
            className="block w-full h-full cursor-pointer"
          />
        </div>
      </section>

      {/* RIGHT TELEMETRY PANEL (Fixed 330px on xl) */}
      <aside className="w-full lg:w-[300px] xl:w-[330px] shrink-0 bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-sm p-4 flex flex-col gap-4 studio-scroll lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-sky-100">
          <h2 className="text-sm font-bold text-slate-950">{t.telemetryTitle}</h2>
          <span className="font-scientific-mono text-xs font-semibold text-emerald-700">
            F = 0 ⇒ Δv = 0
          </span>
        </div>

        {/* Active Inertia Classification Indicator */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-600">
            {t.m1InertiaState}
          </div>
          <div
            className={`p-3 rounded-xl border flex items-center gap-2.5 ${inertiaStatusMeta.bg}`}
          >
            {inertiaStatusMeta.icon}
            <span className="text-[13px] font-bold leading-snug">
              {inertiaStatusMeta.label}
            </span>
          </div>
        </div>

        {/* Live Quantitative Metrics */}
        <div className="grid grid-cols-1 gap-2.5">
          <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              {t.m1NetForce}
            </span>
            <span className="font-scientific-mono text-sm font-bold text-slate-950">
              {telemetry.netForce.toFixed(1)} N
            </span>
          </div>
          <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              {t.m1Acceleration}
            </span>
            <span className="font-scientific-mono text-sm font-bold text-slate-950">
              {telemetry.accel > 0 ? '+' : ''}
              {telemetry.accel.toFixed(2)} m/s²
            </span>
          </div>
          <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              {t.m1Velocity}
            </span>
            <span className="font-scientific-mono text-sm font-bold text-slate-950">
              {telemetry.velocity.toFixed(2)} m/s
            </span>
          </div>
        </div>

        {/* Dynamic Observation Box */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-sky-200 space-y-1.5">
          <div className="text-xs font-bold text-sky-800">{t.m1ObsHeader}</div>
          <p className="text-[13px] text-slate-800 leading-relaxed">
            {getObservationText()}
          </p>
        </div>

        {/* Newton's First Law Reference */}
        <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5 mt-auto">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-900">
              {t.m1LawHeader}
            </span>
            <span className="font-scientific-mono text-xs font-bold text-emerald-700">
              {t.m1LawFormula}
            </span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">{t.m1LawDesc}</p>
        </div>
      </aside>
    </div>
  );
};
