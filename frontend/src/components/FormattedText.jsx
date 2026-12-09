import React from 'react';
import { Text, View } from 'react-native';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';

const stripInternalRefs = (raw) =>
  String(raw || '')
    .replace(/\[(?:Sumber|Ref|SRC|E\d|D\d|M\d)[^\]]*\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

export function normalizeMathAndSymbols(input) {
  let out = String(input || '');
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
  out = out.replace(/\$([^$\n]+)\$/g, '$1');
  const map = [
    [/\\times/g, '×'],
    [/\\div/g, '÷'],
    [/\\leq|\\le(?=\s|$)/g, '≤'],
    [/\\geq|\\ge(?=\s|$)/g, '≥'],
    [/\\pm/g, '±'],
    [/\\approx/g, '≈'],
    [/\\rightarrow|\\to(?=\s|$)/g, '→'],
    [/\^\\circ|\\circ/g, '°'],
    [/\\mu/g, 'μ'],
    [/\\alpha/g, 'α'],
    [/\\beta/g, 'β'],
    [/\\text\{([^}]*)\}/g, '$1'],
    [/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2'],
    [/\^2\b/g, '²'],
    [/\^3\b/g, '³'],
  ];
  map.forEach(([pattern, replacement]) => {
    out = out.replace(pattern, replacement);
  });
  return out;
}

function renderInlineSpans(text, { color, dark = false }) {
  const normalized = normalizeMathAndSymbols(text);
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let keyIdx = 0;
  while ((match = regex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      parts.push(normalized.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <Text
          key={`b-${keyIdx++}`}
          style={{
            fontFamily: fontFamilies.bodySemiBold,
            color: dark ? tokens.color.textOnDark : tokens.color.text,
          }}
        >
          {token.slice(2, -2)}
        </Text>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <Text
          key={`c-${keyIdx++}`}
          style={{
            fontFamily: fontFamilies.mono,
            fontSize: 13,
            backgroundColor: dark ? 'rgba(255,255,255,0.12)' : '#E5E7EB',
            color: dark ? tokens.color.primary : tokens.color.text,
          }}
        >
          {' '}
          {token.slice(1, -1)}{' '}
        </Text>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <Text
          key={`i-${keyIdx++}`}
          style={{
            fontFamily: fontFamilies.body,
            fontStyle: 'italic',
            color,
          }}
        >
          {token.slice(1, -1)}
        </Text>,
      );
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < normalized.length) {
    parts.push(normalized.slice(lastIndex));
  }
  return parts.length ? parts : normalized;
}

export function FormattedText({ text, dark = false }) {
  const color = dark ? tokens.color.textOnDark : tokens.color.text;
  const muted = dark ? tokens.color.mutedOnDark : tokens.color.textMuted;
  const accent = dark ? tokens.color.primary : tokens.color.accent;
  const lines = String(text || '').split('\n');
  return (
    <View style={{ gap: 6, marginTop: 4 }}>
      {lines.map((rawLine, idx) => {
        const line = stripInternalRefs(rawLine).trim();
        if (!line) return <View key={idx} style={{ height: 4 }} />;
        if (/^[-*_]{3,}$/.test(line)) {
          return (
            <View
              key={idx}
              style={{
                height: 1,
                backgroundColor: dark ? 'rgba(255,255,255,0.15)' : tokens.color.border,
                marginVertical: 4,
              }}
            />
          );
        }
        const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          return (
            <Text
              key={idx}
              style={{
                fontFamily: fontFamilies.bodySemiBold,
                fontSize: level === 1 ? 19 : level === 2 ? 17 : 16,
                lineHeight: 24,
                color: dark ? tokens.color.primary : tokens.color.text,
                marginTop: idx > 0 ? 8 : 0,
              }}
            >
              {renderInlineSpans(headingMatch[2], { color: accent, dark })}
            </Text>
          );
        }
        const quoteMatch = line.match(/^>\s*(.+)$/);
        if (quoteMatch) {
          return (
            <View
              key={idx}
              style={{
                borderLeftWidth: 3,
                borderLeftColor: accent,
                paddingLeft: 10,
                paddingVertical: 4,
                backgroundColor: dark ? 'rgba(255,255,255,0.06)' : '#F8FAFC',
                borderRadius: 4,
              }}
            >
              <Text style={{ fontFamily: fontFamilies.body, fontSize: 14, lineHeight: 21, color }}>
                {renderInlineSpans(quoteMatch[1], { color, dark })}
              </Text>
            </View>
          );
        }
        const bulletMatch = line.match(/^(?:•|-|\*)\s+(.+)$/);
        if (bulletMatch) {
          return (
            <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingLeft: 4 }}>
              <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 15, lineHeight: 22, color: accent }}>
                •
              </Text>
              <Text style={{ flex: 1, fontFamily: fontFamilies.body, fontSize: 15, lineHeight: 22, color }}>
                {renderInlineSpans(bulletMatch[1], { color, dark })}
              </Text>
            </View>
          );
        }
        const numMatch = line.match(/^(\d+)\.\s+(.+)$/);
        if (numMatch) {
          return (
            <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingLeft: 4 }}>
              <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 15, lineHeight: 22, color: accent }}>
                {numMatch[1]}.
              </Text>
              <Text style={{ flex: 1, fontFamily: fontFamilies.body, fontSize: 15, lineHeight: 22, color }}>
                {renderInlineSpans(numMatch[2], { color, dark })}
              </Text>
            </View>
          );
        }
        return (
          <Text
            key={idx}
            style={{ fontFamily: fontFamilies.body, fontSize: 15, lineHeight: 22, color: dark ? muted : color }}
          >
            {renderInlineSpans(line, { color: dark ? muted : color, dark })}
          </Text>
        );
      })}
    </View>
  );
}

export default FormattedText;

