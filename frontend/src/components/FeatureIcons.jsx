import React from 'react';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import { tokens } from '../theme/tokens';

const baseProps = (size, color) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: color,
  strokeWidth: 1.9,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
});

/** 1. Cek Gejala — Clipboard + detak/plus medis */
export function IconSymptom({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Rect x="5" y="4" width="14" height="17" rx="2" />
      <Path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" />
      <Line x1="12" y1="9" x2="12" y2="15" />
      <Line x1="9" y1="12" x2="15" y2="12" />
    </Svg>
  );
}

/** 2. Rencana — Kalender jadwal + centang */
export function IconPlan({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Rect x="3" y="5" width="18" height="16" rx="2" />
      <Line x1="8" y1="3" x2="8" y2="7" />
      <Line x1="16" y1="3" x2="16" y2="7" />
      <Line x1="3" y1="10" x2="21" y2="10" />
      <Polyline points="9 15 11 17 15 13" />
    </Svg>
  );
}

/** 3. Nutrisi — Mangkuk sehat + daun */
export function IconNutrition({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Path d="M4 12h16a8 8 0 0 1-16 0Z" />
      <Path d="M12 12V6a4 4 0 0 1 4-4c0 2.5-1.5 4-4 4" />
      <Line x1="8" y1="20" x2="16" y2="20" />
    </Svg>
  );
}

/** 4. Gym — Dumbbell */
export function IconGym({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Line x1="6.5" y1="12" x2="17.5" y2="12" />
      <Rect x="3" y="8.5" width="3.5" height="7" rx="1" />
      <Rect x="17.5" y="8.5" width="3.5" height="7" rx="1" />
      <Line x1="1.5" y1="10.5" x2="1.5" y2="13.5" />
      <Line x1="22.5" y1="10.5" x2="22.5" y2="13.5" />
    </Svg>
  );
}

/** 5. Info Obat — Kapsul obat */
export function IconMedication({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
      <Line x1="8.5" y1="8.5" x2="15.5" y2="15.5" />
    </Svg>
  );
}

/** 6. Penyakit — Kaca pembesar + silang medis */
export function IconDisease({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Circle cx="11" cy="11" r="7" />
      <Line x1="20" y1="20" x2="16.2" y2="16.2" />
      <Line x1="11" y1="8.5" x2="11" y2="13.5" />
      <Line x1="8.5" y1="11" x2="13.5" y2="11" />
    </Svg>
  );
}

/** 7. Asisten AI — Balon chat + kilau AI */
export function IconAssistant({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 20.5l1.5-5.1A8.5 8.5 0 1 1 21 11.5Z" />
      <Path d="M12 7.5 13 10l2.5 1L13 12l-1 2.5L11 12l-2.5-1L11 10l1-2.5Z" />
    </Svg>
  );
}

/** 8. Konsultasi — Stetoskop dokter */
export function IconConsult({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Path d="M6 3v6a5 5 0 0 0 10 0V3" />
      <Line x1="4" y1="3" x2="8" y2="3" />
      <Line x1="14" y1="3" x2="18" y2="3" />
      <Path d="M11 14v3a4 4 0 0 0 8 0v-2" />
      <Circle cx="19" cy="13" r="2" />
    </Svg>
  );
}

/** 9. Panduan — Buku terbuka */
export function IconGuideBook({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2Z" />
      <Path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7Z" />
    </Svg>
  );
}

/** 10. Progres — Grafik tren meningkat */
export function IconProgressChart({ width = 24, color = tokens.color.text }) {
  return (
    <Svg {...baseProps(width, color)}>
      <Polyline points="3 17 9 11 13 15 21 7" />
      <Polyline points="16 7 21 7 21 12" />
      <Line x1="3" y1="20" x2="21" y2="20" />
    </Svg>
  );
}
