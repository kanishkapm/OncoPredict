import React from "react";
import { DensityPoint, TrajectoryPoint } from "../types";

export const SpatialMRIHeatmap: React.FC<{
  responderProb: number;
  earlyAdcShiftPct: number;
  baselineVolume: number;
}> = ({ responderProb, earlyAdcShiftPct, baselineVolume }) => {
  // Deterministic procedural tumor heterogeneity grid rendered as SVG heatmap inside MRI contour
  const gridSize = 18;
  const cells: React.ReactNode[] = [];
  const center = (gridSize - 1) / 2;
  const radiusScale = Math.min(1.0, Math.max(0.55, Math.sqrt(baselineVolume / 30)));

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const dx = (x - center) / (center * 0.85 * radiusScale);
      const dy = (y - center) / (center * 0.78 * radiusScale);
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= 1.0) {
        // Core vs rim biological activity modulated by responderProb & ADC shift
        const ripple = 0.08 * Math.sin(x * 0.9 + y * 0.6);
        const coreWeight = Math.max(0, 1 - dist * 0.85 + ripple);
        // High responderProb -> cooler apoptosis/response core (blue/cyan/green);
        // Low responderProb -> hot active resistant core (orange/red)
        const activity = Math.min(
          1,
          Math.max(0, coreWeight * (1.05 - responderProb * 0.55) + (earlyAdcShiftPct < 5 ? 0.15 : -0.05))
        );
        const hue = Math.round(220 - activity * 215); // 220 (blue) -> 5 (red)
        const alpha = 0.82 * (1 - dist * 0.25);
        cells.push(
          <rect
            key={`${x}-${y}`}
            x={16 + x * 6.5}
            y={16 + y * 6.5}
            width={6.7}
            height={6.7}
            rx={1.4}
            fill={`hsla(${hue}, 92%, 54%, ${alpha.toFixed(2)})`}
          />
        );
      }
    }
  }

  return (
    <div className="mri-heatmap-wrap">
      <svg viewBox="0 0 150 150" className="mri-heatmap-svg" role="img" aria-label="Simulated MRI Parametric Response Map">
        <defs>
          <radialGradient id="mriBg" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="70%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#020617" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="150" height="150" rx="14" fill="url(#mriBg)" />
        {/* Anatomical MRI contour rings */}
        <ellipse cx="75" cy="75" rx="60" ry="54" fill="none" stroke="#334155" strokeWidth="1.5" strokeDasharray="3 2" />
        <ellipse cx="75" cy="75" rx="46" ry="40" fill="none" stroke="#1e293b" strokeWidth="1" />
        {cells}
        <text x="10" y="141" fill="#94a3b8" fontSize="7.5" fontFamily="JetBrains Mono, monospace">
          ADC/DCE MAP • DAY 14
        </text>
      </svg>
      <div className="heatmap-legend">
        <span>Apoptotic Response</span>
        <div className="heatmap-bar" />
        <span>Active Tumor</span>
      </div>
    </div>
  );
};

export const LongitudinalTrajectoryChart: React.FC<{
  trajectory: TrajectoryPoint[];
  metric: "volume" | "adc";
}> = ({ trajectory, metric }) => {
  const width = 480;
  const height = 210;
  const pad = { top: 18, right: 20, bottom: 32, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxDay = Math.max(...trajectory.map((t) => t.day), 56);
  const values =
    metric === "volume"
      ? trajectory.flatMap((t) => [t.volume_lower_cm3, t.volume_upper_cm3])
      : trajectory.flatMap((t) => [t.adc_lower, t.adc_upper]);

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const margin = Math.max(0.15, (rawMax - rawMin) * 0.16);
  const yMin = Math.max(0, rawMin - margin);
  const yMax = rawMax + margin;

  const sx = (day: number) => pad.left + (day / maxDay) * plotW;
  const sy = (val: number) => pad.top + plotH - ((val - yMin) / Math.max(yMax - yMin, 1e-4)) * plotH;

  const meanPts = trajectory.map((t) => `${sx(t.day)},${sy(metric === "volume" ? t.volume_mean_cm3 : t.adc_mean)}`);
  const upperPts = trajectory.map((t) => `${sx(t.day)},${sy(metric === "volume" ? t.volume_upper_cm3 : t.adc_upper)}`);
  const lowerPts = [...trajectory]
    .reverse()
    .map((t) => `${sx(t.day)},${sy(metric === "volume" ? t.volume_lower_cm3 : t.adc_lower)}`);

  const bandPolygon = [...upperPts, ...lowerPts].join(" ");
  const accent = metric === "volume" ? "#0ea5e9" : "#14b8a6";
  const bandFill = metric === "volume" ? "rgba(14, 165, 233, 0.16)" : "rgba(20, 184, 166, 0.18)";

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => yMin + f * (yMax - yMin));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Longitudinal trajectory chart">
      {yTicks.map((tick, idx) => (
        <g key={idx}>
          <line x1={pad.left} y1={sy(tick)} x2={width - pad.right} y2={sy(tick)} stroke="#e2e8f0" strokeDasharray="3 3" />
          <text x={pad.left - 8} y={sy(tick) + 3} textAnchor="end" fontSize="10" fill="#64748b" fontFamily="JetBrains Mono, monospace">
            {metric === "volume" ? tick.toFixed(1) : tick.toFixed(2)}
          </text>
        </g>
      ))}
      {trajectory
        .filter((t) => t.day % 14 === 0)
        .map((t) => (
          <text
            key={t.day}
            x={sx(t.day)}
            y={height - 10}
            textAnchor="middle"
            fontSize="10"
            fill="#64748b"
            fontFamily="JetBrains Mono, monospace"
          >
            D{t.day}
          </text>
        ))}

      {/* 90% Credible Interval Band */}
      <polygon points={bandPolygon} fill={bandFill} />

      {/* Mean trajectory line */}
      <polyline fill="none" stroke={accent} strokeWidth="2.6" strokeLinejoin="round" points={meanPts.join(" ")} />

      {/* Data nodes */}
      {trajectory.map((t) => {
        const v = metric === "volume" ? t.volume_mean_cm3 : t.adc_mean;
        return (
          <circle key={t.day} cx={sx(t.day)} cy={sy(v)} r="3.4" fill="#ffffff" stroke={accent} strokeWidth="2" />
        );
      })}

      <text x={pad.left} y={11} fontSize="10" fill="#475569" fontWeight="600">
        {metric === "volume" ? "Tumor Volume (cm³) — Mean & 90% Credible Interval" : "Quantitative ADC (×10⁻³ mm²/s) — Early Biological Shift"}
      </text>
    </svg>
  );
};

export const UncertaintyDensityChart: React.FC<{ curve: DensityPoint[] }> = ({ curve }) => {
  const width = 420;
  const height = 165;
  const pad = { top: 16, right: 16, bottom: 26, left: 16 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxPdf = Math.max(...curve.flatMap((c) => [c.responder_pdf, c.non_responder_pdf]), 0.5);
  const sx = (x: number) => pad.left + x * plotW;
  const sy = (y: number) => pad.top + plotH - (y / maxPdf) * plotH;

  const respArea = [
    `${sx(0)},${sy(0)}`,
    ...curve.map((c) => `${sx(c.x)},${sy(c.responder_pdf)}`),
    `${sx(1)},${sy(0)}`,
  ].join(" ");

  const nonRespArea = [
    `${sx(0)},${sy(0)}`,
    ...curve.map((c) => `${sx(c.x)},${sy(c.non_responder_pdf)}`),
    `${sx(1)},${sy(0)}`,
  ].join(" ");

  const respLine = curve.map((c) => `${sx(c.x)},${sy(c.responder_pdf)}`).join(" ");
  const nonRespLine = curve.map((c) => `${sx(c.x)},${sy(c.non_responder_pdf)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Uncertainty posterior density chart">
      <line x1={pad.left} y1={sy(0)} x2={width - pad.right} y2={sy(0)} stroke="#cbd5e1" strokeWidth="1.2" />
      <line x1={sx(0.5)} y1={pad.top} x2={sx(0.5)} y2={sy(0)} stroke="#94a3b8" strokeDasharray="3 3" />

      <polygon points={nonRespArea} fill="rgba(244, 63, 94, 0.18)" />
      <polyline fill="none" stroke="#e11d48" strokeWidth="2.2" points={nonRespLine} />

      <polygon points={respArea} fill="rgba(14, 165, 233, 0.22)" />
      <polyline fill="none" stroke="#0284c7" strokeWidth="2.4" points={respLine} />

      <text x={pad.left} y={height - 7} fontSize="9.5" fill="#64748b">
        Non-Responder Regime
      </text>
      <text x={sx(0.5)} y={height - 7} textAnchor="middle" fontSize="9.5" fill="#64748b">
        Overlap = Uncertainty
      </text>
      <text x={width - pad.right} y={height - 7} textAnchor="end" fontSize="9.5" fill="#64748b">
        Responder Regime
      </text>
    </svg>
  );
};
