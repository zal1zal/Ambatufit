import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import IconHome from '../../assets/icon-home.svg';
import IconNext from '../../assets/icon-next.svg';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  DosageFormVisual,
  MedicationCategoryMark,
  ProfessionalAvatar,
  extractImageUrl,
} from './VisualAssets';

export function PrimaryButton({
  title,
  onPress,
  disabled,
  loading,
  loadingLabel,
  accessibilityLabel,
  style,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        disabled && !loading && { backgroundColor: tokens.color.border },
        pressed && !disabled && !loading && { backgroundColor: tokens.color.primaryStrong },
        style,
      ]}
    >
      {loading ? (
        <Text style={styles.primaryText}>{loadingLabel || title}</Text>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Text style={styles.primaryText}>{title}</Text>
          <IconNext width={22} height={22} />
        </View>
      )}
    </Pressable>
  );
}
export function SecondaryButton({
  title,
  onPress,
  style,
  disabled,
  selected = false,
  accessibilityLabel,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={selected ? { selected: true } : undefined}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondary,
        selected && styles.secondarySelected,
        disabled && { opacity: 0.5, backgroundColor: tokens.color.background },
        pressed && !disabled && {
          backgroundColor: selected ? tokens.color.primaryStrong : tokens.color.grid,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.secondaryText,
          selected && { color: tokens.color.textOnPrimary },
          disabled && { color: tokens.color.textMuted },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  helperText,
  secureTextEntry,
  keyboardType,
  multiline,
  accessibilityLabel,
  disabled = false,
  editable = true,
  dark = false,
  autoCapitalize,
  style,
}) {
  const [focused, setFocused] = useState(false);
  const isDisabled = disabled || editable === false;
  const isInvalid = Boolean(error);

  const wrapperBorderColor = isInvalid
    ? tokens.color.danger
    : focused
      ? tokens.color.accent
      : tokens.color.border;
  const wrapperBorderWidth = !isInvalid && focused ? tokens.borderWidth.focus : tokens.borderWidth.hairline;
  const inputBorderColor = isInvalid
    ? tokens.color.danger
    : focused
      ? tokens.color.accent
      : tokens.color.border;

  return (
    <View
      style={[
        styles.textFieldWrapper,
        {
          borderColor: wrapperBorderColor,
          borderWidth: wrapperBorderWidth,
          backgroundColor: dark ? tokens.color.surfaceDarkRaised : tokens.color.surface,
        },
        style,
      ]}
    >
      {label ? (
        <Text style={[styles.label, dark && { color: tokens.color.textOnDark }]}>{label}</Text>
      ) : null}
      <TextInput
        accessibilityLabel={accessibilityLabel || label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={tokens.color.textMuted}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        multiline={multiline}
        editable={!isDisabled}
        autoCapitalize={autoCapitalize}
        textAlignVertical={multiline ? 'top' : 'center'}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          { borderColor: inputBorderColor },
          isDisabled && { backgroundColor: tokens.color.background, color: tokens.color.textMuted },
          multiline && { minHeight: 96, paddingVertical: 10 },
        ]}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[styles.helperText, dark && { color: tokens.color.mutedOnDark }]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}
export function Card({ children, dark = false, tone, compact = false, style }) {
  const resolvedTone = tone || (dark ? 'dark' : 'light');
  const toneStyle =
    resolvedTone === 'dark'
      ? styles.dark
      : resolvedTone === 'loading' || resolvedTone === 'accent'
        ? styles.cardAccent
        : resolvedTone === 'warning'
          ? styles.cardWarning
          : resolvedTone === 'danger'
            ? styles.cardDanger
            : resolvedTone === 'success'
              ? styles.cardSuccess
              : null;
  return (
    <View
      style={[
        styles.card,
        compact && { padding: 12, gap: 8 },
        toneStyle,
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function ContentCard({ eyebrow, title, subtitle, children, tone = 'light', compact = true, style }) {
  const eyebrowColor =
    tone === 'warning'
      ? tokens.color.warning
      : tone === 'danger'
        ? tokens.color.danger
        : tone === 'success'
          ? tokens.color.success
          : undefined;
  return (
    <Card tone={tone} compact={compact} style={style}>
      {eyebrow ? (
        <TechnicalLabel dark={tone === 'dark'} style={eyebrowColor ? { color: eyebrowColor } : undefined}>
          {eyebrow}
        </TechnicalLabel>
      ) : null}
      {title ? (
        <Text
          style={[
            styles.cardTitle,
            { marginTop: 0 },
            tone === 'dark' && { color: tokens.color.textOnDark },
          ]}
        >
          {title}
        </Text>
      ) : null}
      {subtitle ? (
        <Text
          style={[
            styles.bodySmall,
            { marginTop: 0 },
            tone === 'dark' && { color: tokens.color.mutedOnDark },
          ]}
        >
          {subtitle}
        </Text>
      ) : null}
      {children}
    </Card>
  );
}
export function DarkHeroCard({ eyebrow, rightLabel, title, subtitle, children, style }) {
  return (
    <View style={[styles.heroDark, style]}>
      {eyebrow || rightLabel ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          {eyebrow ? <TechnicalLabel dark>{eyebrow}</TechnicalLabel> : <View />}
          {rightLabel ? <TechnicalLabel dark>{rightLabel}</TechnicalLabel> : null}
        </View>
      ) : null}
      {title ? (
        <Text style={[styles.sectionTitle, { color: tokens.color.textOnDark }]}>{title}</Text>
      ) : null}
      {subtitle ? (
        <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0 }]}>
          {subtitle}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
export function StatusBadge({ label, variant = 'info', icon, onPress, style }) {
  const palette = {
    active: { bg: tokens.color.successBackground, text: tokens.color.success, border: null },
    success: { bg: tokens.color.successBackground, text: tokens.color.success, border: null },
    warning: { bg: tokens.color.warningBackground, text: tokens.color.warning, border: null },
    review: { bg: tokens.color.warningBackground, text: tokens.color.warning, border: null },
    urgent: { bg: tokens.color.dangerBackground, text: tokens.color.danger, border: null },
    danger: { bg: tokens.color.dangerBackground, text: tokens.color.danger, border: null },
    error: { bg: tokens.color.dangerBackground, text: tokens.color.danger, border: null },
    failed: { bg: tokens.color.dangerBackground, text: tokens.color.danger, border: null },
    info: { bg: tokens.color.accentBackground, text: tokens.color.accent, border: null },
    citation: { bg: tokens.color.accentBackground, text: tokens.color.accent, border: null },
    draft: { bg: tokens.color.primary, text: tokens.color.textOnPrimary, border: null },
    suggested: { bg: tokens.color.surface, text: tokens.color.text, border: tokens.color.border },
    tagSelected: { bg: tokens.color.accentBackground, text: tokens.color.accent, border: tokens.color.accent },
    tagAvailable: { bg: tokens.color.surface, text: tokens.color.text, border: tokens.color.border },
  }[variant] || { bg: tokens.color.accentBackground, text: tokens.color.accent, border: null };

  const content = (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: palette.bg,
          borderWidth: palette.border ? 1 : 0,
          borderColor: palette.border || 'transparent',
        },
        style,
      ]}
    >
      {icon ? <Text style={[styles.badgeText, { color: palette.text }]}>{icon}</Text> : null}
      <Text style={[styles.badgeText, { color: palette.text }]}>{label}</Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={onPress}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        {content}
      </Pressable>
    );
  }
  return content;
}
export function AccordionSection({ title, summary, defaultOpen = false, children, style }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={{
          minHeight: 44,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardTitle}>{title}</Text>
          {!open && summary ? (
            <Text style={styles.bodySmall} numberOfLines={2}>
              {summary}
            </Text>
          ) : null}
        </View>
        <Text
          style={{
            fontFamily: fontFamilies.bodySemiBold,
            fontSize: 18,
            color: tokens.color.accent,
          }}
        >
          {open ? '⌃' : '⌄'}
        </Text>
      </Pressable>
      {open ? <View style={{ gap: 8, marginTop: 4 }}>{children}</View> : null}
    </Card>
  );
}
export function TechnicalLabel({ children, dark = false, style }) {
  return (
    <Text style={[styles.tech, dark && { color: tokens.color.primary }, style]}>{children}</Text>
  );
}
export function PageTitle({ eyebrow, title, subtitle }) {
  return (
    <View style={{ gap: 8, marginBottom: 4 }}>
      {eyebrow ? <TechnicalLabel>{eyebrow}</TechnicalLabel> : null}
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}
export function SafetyNotice({ level = 'urgent', title, message, style }) {
  const config =
    level === 'urgent'
      ? {
          bg: tokens.color.dangerBackground,
          border: tokens.color.danger,
          accent: tokens.color.danger,
          defaultTitle: 'Penting: Bantuan Medis',
        }
      : level === 'none' || level === 'info'
        ? {
            bg: tokens.color.accentBackground,
            border: tokens.color.accent,
            accent: tokens.color.accent,
            defaultTitle: 'Informasi Edukatif',
          }
        : {
            bg: tokens.color.warningBackground,
            border: tokens.color.warning,
            accent: tokens.color.warning,
            defaultTitle: 'Perhatian',
          };
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.notice,
        {
          backgroundColor: config.bg,
          borderColor: config.border,
        },
        style,
      ]}
    >
      <Text style={[styles.cardTitle, { fontSize: 15, lineHeight: 20, marginTop: 0, color: config.accent }]}>
        {title || config.defaultTitle}
      </Text>
      <Text style={[styles.body, { color: tokens.color.text, marginTop: 0 }]}>{message}</Text>
    </View>
  );
}
export const SafetyBanner = SafetyNotice;

export function SuccessNotice({ message, onDismiss, style }) {
  if (!message) return null;
  return (
    <View
      accessibilityRole="alert"
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          backgroundColor: tokens.color.successBackground,
          borderWidth: 1,
          borderColor: tokens.color.success,
          borderLeftWidth: tokens.borderWidth.safetyRail,
          borderLeftColor: tokens.color.success,
          borderRadius: tokens.radius.md,
          paddingVertical: 10,
          paddingHorizontal: 14,
        },
        style,
      ]}
    >
      <Text
        style={{
          flex: 1,
          fontFamily: fontFamilies.bodySemiBold,
          fontSize: 14,
          lineHeight: 20,
          color: tokens.color.success,
        }}
      >
        ✓  {message}
      </Text>
      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tutup notifikasi"
          hitSlop={10}
          onPress={onDismiss}
          style={{ minHeight: 32, minWidth: 32, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 16, color: tokens.color.success }}>
            ×
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export {
  BannerAccentVisual,
  DosageFormVisual,
  EmptyStateIllustration,
  GymEditorialVisual,
  MedicationCategoryMark,
  NutritionCategoryVisual,
  OrganSystemVisual,
  ProfessionalAvatar,
  REMOTE_ILLUSTRATIONS,
  REMOTE_PHOTOS,
  SafeVisualImage,
  extractImageUrl,
} from './VisualAssets';
export { FormattedText, normalizeMathAndSymbols } from './FormattedText';

export function InfoList({ items = [], style }) {
  const valid = (items || []).filter((it) => it && it.value);
  if (!valid.length) return null;
  return (
    <View style={[{ gap: 0 }, style]}>
      {valid.map((item, idx) => {
        const hasLabel = Boolean(item.label);
        const valueStr = String(item.value);
        const isLong = valueStr.length > 26;
        return (
          <View
            key={`${item.label || 'row'}-${idx}`}
            style={{
              paddingVertical: 8,
              borderBottomWidth: idx < valid.length - 1 ? 1 : 0,
              borderBottomColor: tokens.color.grid,
              flexDirection: hasLabel && !isLong ? 'row' : 'column',
              justifyContent: hasLabel && !isLong ? 'space-between' : 'flex-start',
              alignItems: hasLabel && !isLong ? 'flex-start' : 'stretch',
              gap: hasLabel && !isLong ? 12 : 2,
            }}
          >
            {hasLabel ? (
              <Text
                style={{
                  fontFamily: fontFamilies.bodyMedium,
                  fontSize: 14,
                  lineHeight: 20,
                  color: tokens.color.textMuted,
                  flexShrink: 0,
                }}
              >
                {item.label}
              </Text>
            ) : null}
            <Text
              style={{
                fontFamily: fontFamilies.bodySemiBold,
                fontSize: 14,
                lineHeight: 21,
                color: tokens.color.text,
                flex: hasLabel && !isLong ? 1 : undefined,
                textAlign: hasLabel && !isLong ? 'right' : 'left',
              }}
            >
              {valueStr}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function SimpleTable({ headers = [], rows = [] }) {
  if (!headers.length || !rows.length) return null;
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: tokens.color.border,
        borderRadius: tokens.radius.sm,
        overflow: 'hidden',
        marginTop: 6,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: tokens.color.warningBackground,
          borderBottomWidth: 1,
          borderColor: tokens.color.border,
        }}
      >
        {headers.map((h, i) => (
          <Text
            key={i}
            style={{
              flex: 1,
              padding: 8,
              fontFamily: fontFamilies.bodySemiBold,
              fontSize: 14,
              lineHeight: 20,
              color: tokens.color.text,
            }}
          >
            {h}
          </Text>
        ))}
      </View>
      {rows.map((row, rIdx) => (
        <View
          key={rIdx}
          style={{
            flexDirection: 'row',
            backgroundColor: rIdx % 2 === 0 ? tokens.color.surface : tokens.color.background,
            borderBottomWidth: rIdx < rows.length - 1 ? 1 : 0,
            borderColor: tokens.color.border,
          }}
        >
          {row.map((cell, cIdx) => (
            <Text
              key={cIdx}
              style={{
                flex: 1,
                padding: 8,
                fontFamily: cIdx === 0 ? fontFamilies.bodySemiBold : fontFamilies.body,
                fontSize: 14,
                lineHeight: 20,
                color: tokens.color.text,
              }}
            >
              {Array.isArray(cell)
                ? cell
                    .map((item) =>
                      item && typeof item === 'object'
                        ? item.label || item.name || item.title || ''
                        : String(item ?? ''),
                    )
                    .filter(Boolean)
                    .join(', ') || '—'
                : cell && typeof cell === 'object'
                  ? String(cell.label || cell.name || cell.title || '—')
                  : String(cell ?? '—')}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export function cleanWebCitations(citations) {
  return (citations || []).filter((c) => {
    const url = String(c?.url || '').trim();
    if (!url.startsWith('https://')) return false;
    if (url.includes('example.invalid')) return false;
    // Exclude static synthetic benchmark DOI or raw fallback links from visual "Referensi Internet"
    if (url.includes('doi.org/10.6084/m9.figshare.22687585')) return false;
    return true;
  });
}

export function formatIndonesianDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return typeof iso === 'string' || typeof iso === 'number' ? String(iso) : '—';
  }
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, pukul ${hh}.${mm}`;
}

export function formatSlotDateParts(startsAt, endsAt) {
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) {
    const safeDate =
      typeof startsAt === 'string' || typeof startsAt === 'number' ? String(startsAt) : '—';
    return { day: 'Jadwal', date: safeDate, time: '' };
  }
  const sh = String(start.getHours()).padStart(2, '0');
  const sm = String(start.getMinutes()).padStart(2, '0');
  let timeRange = `${sh}.${sm} WIB`;
  if (endsAt) {
    const end = new Date(endsAt);
    if (!Number.isNaN(end.getTime())) {
      const eh = String(end.getHours()).padStart(2, '0');
      const em = String(end.getMinutes()).padStart(2, '0');
      timeRange = `${sh}.${sm} – ${eh}.${em} WIB`;
    }
  }
  return {
    day: days[start.getDay()],
    date: `${start.getDate()} ${shortMonths[start.getMonth()]} ${start.getFullYear()}`,
    time: timeRange,
  };
}

export { CameraBarcodeScanner } from './CameraBarcodeScanner';

export function ServiceStatusNotice({ status, provider }) {
  const isSuccess = status === 'available' || status === 'connected' || status === 'success';
  const railColor = isSuccess ? tokens.color.success : tokens.color.danger;
  const bgColor = isSuccess ? tokens.color.successBackground : tokens.color.dangerBackground;
  const borderColor = isSuccess ? tokens.color.success : tokens.color.danger;
  const lowerProvider = String(provider || '').toLowerCase();
  const cleanProvider =
    lowerProvider === 'ambatunoutrish' || lowerProvider === 'ambatunourish'
      ? 'AmbatuNourish'
      : lowerProvider === 'ambatumove'
        ? 'AmbatuMove'
        : provider;
  return (
    <View
      style={[
        styles.status,
        {
          backgroundColor: bgColor,
          borderColor,
          borderLeftColor: railColor,
        },
      ]}
    >
      <Text style={[styles.cardTitle, { fontSize: 14, lineHeight: 20, marginTop: 0, color: railColor }]}>
        {cleanProvider} ·{' '}
        {isSuccess
          ? 'Tersedia'
          : status === 'not_configured'
            ? 'Belum terhubung'
            : 'Tidak tersedia'}
      </Text>
      <Text style={[styles.bodySmall, { color: tokens.color.text }]}>
        {isSuccess
          ? 'Layanan mitra siap digunakan.'
          : status === 'empty'
            ? 'Belum ada hasil yang sesuai.'
            : status === 'not_configured'
              ? 'Layanan mitra belum terhubung.'
              : 'Layanan mitra sedang tidak tersedia. Coba lagi nanti.'}
      </Text>
    </View>
  );
}
export function ScreenState({ title, message, action, onPress, tone = 'light' }) {
  return (
    <Card tone={tone}>
      <Text style={styles.cardTitle}>{title}</Text>
      {message ? <Text style={styles.body}>{message}</Text> : null}
      {action ? <SecondaryButton title={action} onPress={onPress} /> : null}
    </Card>
  );
}
const PROVIDER_NAME_MAP = {
  ambatufit: 'AmbatuFit',
  ambatumove: 'AmbatuMove',
  ambatunourish: 'AmbatuNourish',
  ambatunoutrish: 'AmbatuNourish',
  internal_rag: 'Panduan AmbatuFit',
};
const SPECIALTY_NAME_MAP = {
  doctor: 'Dokter',
  dietitian: 'Ahli Gizi',
};
export function GuidanceCard({ item, status }) {
  const rawProvider = item?.source?.provider_id || item?.source_provider_id;
  const providerLabel = rawProvider
    ? PROVIDER_NAME_MAP[String(rawProvider).toLowerCase()] || 'Panduan Personal'
    : null;
  const rawDesc =
    item?.description || item?.summary || 'Ikuti informasi umum sesuai profil kesehatan Anda.';
  const cleanDesc = String(rawDesc).replace(/\s*\(Dasar panduan:[^)]*\)\.?\s*/gi, '').trim() || rawDesc;
  return (
    <Card>
      {providerLabel ? <TechnicalLabel>{providerLabel}</TechnicalLabel> : null}
      <Text style={styles.cardTitle}>{item?.title || item?.name || 'Informasi kesehatan'}</Text>
      <Text style={styles.body}>{cleanDesc}</Text>
      {status === 'needs_review' ? (
        <Text style={styles.error}>Perlu peninjauan profesional sebelum aktivitas fisik.</Text>
      ) : status === 'unavailable' ? (
        <Text style={styles.bodySmall}>Panduan ini sedang tidak tersedia.</Text>
      ) : null}
    </Card>
  );
}
export function ProfessionalCard({ item, onPress }) {
  const name = item?.name || item?.display_name || 'Tenaga profesional';
  const rawSpec = item?.specialty || item?.specialty_name;
  const specialty = rawSpec
    ? SPECIALTY_NAME_MAP[String(rawSpec).toLowerCase()] || rawSpec
    : 'Tenaga Kesehatan';
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ProfessionalAvatar
            specialty={rawSpec}
            avatarUrl={extractImageUrl(item)}
            size={50}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.cardTitle}>{name}</Text>
            <Text style={styles.bodySmall}>{specialty}</Text>
          </View>
          <Text style={styles.link}>Jadwal ›</Text>
        </View>
      </Card>
    </Pressable>
  );
}
export function ProviderAttribution({ children }) {
  return <Text style={styles.tech}>{children}</Text>;
}
export function MedicationSourceAttribution({ source }) {
  if (!source || !source.reference_id || !source.title || !source.verified_at) return null;
  const formattedDate = formatIndonesianDate(source.verified_at) || source.verified_at;
  return (
    <View style={{ gap: 4, marginTop: 4 }}>
      <Text style={styles.body}>{source.title}</Text>
      <Text style={styles.bodySmall}>Diverifikasi: {formattedDate}</Text>
    </View>
  );
}
export function MedicationSafetyNotice({ status = 'informational', message }) {
  const level =
    status === 'restricted'
      ? 'urgent'
      : status === 'unavailable'
        ? 'review_recommended'
        : 'info';
  const title =
    status === 'restricted'
      ? undefined
      : status === 'unavailable'
        ? 'Informasi Obat Tidak Tersedia'
        : 'Informasi Keselamatan';
  return <SafetyNotice level={level} title={title} message={message} />;
}
export function MedicationInformationCard({ item, onPress }) {
  if (!item || !item.source?.reference_id) return null;
  const isLimited = item.category === 'obat_bebas_terbatas';
  const badgeBg = isLimited ? '#EFF6FF' : '#F0FDF4';
  const badgeBorder = isLimited ? '#BFDBFE' : '#BBF7D0';
  const indications = Array.isArray(item.general_indications)
    ? item.general_indications
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    : [];
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: badgeBg,
              borderWidth: 1,
              borderColor: badgeBorder,
            }}
          >
            <MedicationCategoryMark category={item.category} size={14} />
            <Text
              style={{
                fontFamily: fontFamilies.bodySemiBold,
                fontSize: 13,
                lineHeight: 18,
                color: tokens.color.text,
              }}
            >
              {isLimited ? 'Obat Bebas Terbatas' : 'Obat Bebas'}
            </Text>
          </View>
          <Text style={styles.link}>Detail ›</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <DosageFormVisual
            dosageForm={item.dosage_form}
            name={item.display_name}
            size={56}
          />
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16, lineHeight: 22 }]}>
              {item.display_name}
            </Text>
            <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>
              Zat aktif: {item.active_ingredient}
            </Text>
          </View>
        </View>
        {indications.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 6,
              paddingTop: 8,
              borderTopWidth: 1,
              borderTopColor: tokens.color.grid,
            }}
          >
            {indications.slice(0, 3).map((ind, idx) => (
              <View
                key={`ind-${idx}`}
                style={{
                  backgroundColor: tokens.color.background,
                  borderRadius: tokens.radius.sm,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                }}
              >
                <Text
                  numberOfLines={2}
                  style={{
                    fontFamily: fontFamilies.bodyMedium,
                    fontSize: 13,
                    lineHeight: 18,
                    color: tokens.color.textMuted,
                  }}
                >
                  {ind}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}
export function ConsentToggle({ value, onChange }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.consent}
    >
      <View style={[styles.checkbox, value && { backgroundColor: tokens.color.primary }]}>
        <Text>{value ? '✓' : ''}</Text>
      </View>
      <Text style={[styles.body, { flex: 1 }]}>
        Bagikan ringkasan penilaian awal yang Anda pilih hanya kepada profesional dalam pemesanan
        ini. Persetujuan ini bersifat khusus dan dapat dicabut.
      </Text>
    </Pressable>
  );
}
export function BottomTabItem({ label, active, onPress, icon: Icon }) {
  const canRenderIcon = typeof Icon === 'function' || typeof Icon === 'string';
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 62,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 2,
        gap: 3,
      }}
    >
      <View
        style={{
          height: 3,
          width: 24,
          backgroundColor: active ? tokens.color.primary : 'transparent',
        }}
      />
      <View
        style={{
          height: 30,
          width: 42,
          borderRadius: tokens.radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: active ? tokens.color.primary : 'transparent',
        }}
      >
        {canRenderIcon ? <Icon width={22} height={22} /> : null}
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={1.15}
        ellipsizeMode="tail"
        style={{
          fontFamily: active ? fontFamilies.bodySemiBold : fontFamilies.bodyMedium,
          fontSize: 11,
          lineHeight: 14,
          textAlign: 'center',
          color: active ? tokens.color.text : tokens.color.textMuted,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function BackButton({ navigation }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Kembali"
      onPress={() =>
        navigation.canGoBack()
          ? navigation.goBack()
          : navigation.navigate('MainTabs', { screen: 'Home' })
      }
      style={({ pressed }) => [
        styles.footerBack,
        pressed && { backgroundColor: tokens.color.surfaceDarkRaised },
      ]}
    >
      <Text style={styles.footerBackText}>←  Kembali</Text>
    </Pressable>
  );
}
export function HomeButton({ navigation }) {
  const canRenderHomeIcon = typeof IconHome === 'function' || typeof IconHome === 'string';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Beranda"
      onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
      style={({ pressed }) => [
        styles.footerHome,
        pressed && { backgroundColor: tokens.color.grid },
      ]}
    >
      {canRenderHomeIcon ? <IconHome width={20} height={20} /> : <Text style={styles.footerHomeText}>⌂</Text>}
      <Text style={styles.footerHomeText}>Beranda</Text>
    </Pressable>
  );
}
export function EvidenceInput({ evidence, value, onChange, error }) {
  const options = evidence.options || evidence.allowed_values || [];
  const type = String(evidence.value_type || 'text').toLowerCase();
  const boolean = type.includes('bool');
  const multi = type === 'multichoice';
  const label = evidence.question_id || evidence.label_id || 'Pertanyaan gejala';
  const [draftText, setDraftText] = useState('');
  const [pickedCodes, setPickedCodes] = useState(() =>
    Array.isArray(value) ? value : value != null && value !== '' ? [value] : [],
  );

  const isNumericScale =
    options.length > 5 &&
    options.every((opt) => typeof (typeof opt === 'object' ? opt.value : opt) === 'number');

  const labelForVal = (val) => {
    const match = options.find((o) => (typeof o === 'object' ? o.value : o) === val);
    if (!match) return String(val);
    return typeof match === 'object' ? (match.label_id ?? String(val)) : String(match);
  };

  if (boolean || (options.length > 0 && options.length <= 5)) {
    return (
      <Card style={error ? { borderColor: tokens.color.danger } : null}>
        <Text style={styles.cardTitle}>{label}</Text>
        {evidence.description ? <Text style={styles.bodySmall}>{evidence.description}</Text> : null}
        <View style={{ gap: 8, marginTop: 8 }}>
          {(options.length ? options : [true, false]).map((opt, index) => {
            const v = typeof opt === 'object' ? (opt.value ?? opt.code) : opt;
            const choiceLabel =
              typeof opt === 'object'
                ? (opt.label_id ?? opt.label ?? opt.name ?? `Pilihan ${index + 1}`)
                : typeof opt === 'boolean'
                  ? opt
                    ? 'Ya'
                    : 'Tidak'
                  : `Pilihan ${index + 1}`;
            const selected = multi ? Array.isArray(value) && value.includes(v) : value === v;
            return (
              <Pressable
                key={String(v)}
                accessibilityRole={multi ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: selected }}
                onPress={() =>
                  onChange(
                    multi
                      ? selected
                        ? value.filter((x) => x !== v)
                        : [...(Array.isArray(value) ? value : []), v]
                      : v,
                  )
                }
                style={[styles.option, selected && styles.selected]}
              >
                <Text style={styles.body}>{choiceLabel}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
    );
  }

  if (isNumericScale) {
    return (
      <Card style={error ? { borderColor: tokens.color.danger } : null}>
        <Text style={styles.cardTitle}>{label}</Text>
        <Text style={styles.bodySmall}>Ketik angka 0 sampai 10 atau pilih skala cepat:</Text>
        <TextInput
          accessibilityLabel={label}
          value={value == null ? '' : String(value)}
          onChangeText={(txt) => {
            const cleaned = txt.replace(/[^0-9]/g, '');
            if (!cleaned) onChange(undefined);
            else {
              const num = Math.min(10, Math.max(0, Number(cleaned)));
              onChange(num);
            }
          }}
          keyboardType="numeric"
          placeholder="0 - 10"
          style={styles.input}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
          {options.map((opt) => {
            const v = typeof opt === 'object' ? opt.value : opt;
            const selected = value === v;
            return (
              <Pressable
                key={String(v)}
                onPress={() => onChange(v)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  paddingVertical: 10,
                  paddingHorizontal: 10,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: selected ? tokens.color.text : tokens.color.border,
                  backgroundColor: selected ? tokens.color.primary : tokens.color.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={styles.bodySmall}>{String(v)}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
    );
  }

  if (options.length > 5) {
    const q = draftText.trim().toLowerCase();
    const suggestions = q
      ? options
          .filter((opt) => {
            const lbl = String(
              opt && typeof opt === 'object'
                ? (opt.label_id ?? opt.label ?? opt.value ?? '')
                : (opt ?? ''),
            ).toLowerCase();
            return lbl.includes(q);
          })
          .slice(0, 5)
      : [];

    const addChoice = (val) => {
      if (multi) {
        const next = pickedCodes.includes(val) ? pickedCodes : [...pickedCodes, val];
        setPickedCodes(next);
        setDraftText('');
        onChange(next);
      } else {
        setPickedCodes([val]);
        setDraftText(labelForVal(val));
        onChange(val);
      }
    };

    const removeChoice = (val) => {
      const next = pickedCodes.filter((x) => x !== val);
      setPickedCodes(next);
      onChange(multi ? (next.length ? next : undefined) : undefined);
    };

    return (
      <Card style={error ? { borderColor: tokens.color.danger } : null}>
        <Text style={styles.cardTitle}>{label}</Text>
        <Text style={styles.bodySmall}>
          Tulis jawaban Anda langsung di kolom ini (tersedia saran otomatis saat mengetik).
        </Text>
        <TextInput
          accessibilityLabel={label}
          value={draftText}
          onChangeText={(txt) => {
            setDraftText(txt);
            const trimmed = txt.trim();
            if (multi) {
              const combined = trimmed ? [...pickedCodes, trimmed] : pickedCodes;
              onChange(combined.length ? combined : undefined);
            } else {
              onChange(trimmed || undefined);
            }
          }}
          placeholder="Contoh: ulu hati, kepala, kaki kanan, nyeri tajam..."
          style={styles.input}
        />
        {pickedCodes.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {pickedCodes.map((code) => (
              <Pressable
                key={String(code)}
                onPress={() => removeChoice(code)}
                style={[styles.option, styles.selected, { minHeight: 44, paddingVertical: 8, paddingHorizontal: 12 }]}
              >
                <Text style={styles.bodySmall}>{labelForVal(code)} ×</Text>
              </Pressable>
            ))}
          </View>
        )}
        {suggestions.length > 0 && (
          <View style={{ gap: 6, marginTop: 4 }}>
            <Text style={styles.bodySmall}>Pilih saran yang sesuai:</Text>
            {suggestions.map((opt) => {
              const v = typeof opt === 'object' ? (opt.value ?? opt.code) : opt;
              const lbl = typeof opt === 'object' ? (opt.label_id ?? String(v)) : String(opt);
              return (
                <Pressable
                  key={String(v)}
                  onPress={() => addChoice(v)}
                  style={[styles.option, { minHeight: 44, paddingVertical: 10 }]}
                >
                  <Text style={styles.bodySmall}>+ {lbl}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>
    );
  }

  return (
    <Card style={error ? { borderColor: tokens.color.danger } : null}>
      <Text style={styles.cardTitle}>{label}</Text>
      {evidence.description ? <Text style={styles.bodySmall}>{evidence.description}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        value={value == null ? '' : String(value)}
        onChangeText={onChange}
        keyboardType={type.includes('number') ? 'numeric' : 'default'}
        style={styles.input}
      />
    </Card>
  );
}
export function ScreenShell({
  children,
  accentBarHeight = 7,
  contentStyle,
  includeBottomInset = true,
}) {
  const safeEdges = includeBottomInset
    ? ['top', 'left', 'right', 'bottom']
    : ['top', 'left', 'right'];
  return (
    <SafeAreaView
      edges={safeEdges}
      style={{ flex: 1, backgroundColor: tokens.color.background }}
    >
      <View style={{ height: accentBarHeight, backgroundColor: tokens.color.primary }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
      >
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.screen,
            { paddingBottom: includeBottomInset ? 40 : 28 },
            contentStyle,
          ]}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = {
  screen: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 32,
    gap: 12,
    width: '100%',
    maxWidth: tokens.layout.contentMaxWidth,
    alignSelf: 'center',
  },
  title: {
    fontFamily: fontFamilies.display,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: 0,
    color: tokens.color.text,
  },
  sectionTitle: {
    fontFamily: fontFamilies.displaySemiBold,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: 0,
    color: tokens.color.text,
  },
  subtitle: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    lineHeight: 21,
    color: tokens.color.textMuted,
  },
  tech: {
    fontFamily: fontFamilies.mono,
    fontSize: 12,
    lineHeight: 17,
    letterSpacing: 0.5,
    color: tokens.color.accent,
  },
  micro: {
    fontFamily: fontFamilies.mono,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.3,
    color: tokens.color.textMuted,
  },
  label: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    lineHeight: 21,
    color: tokens.color.text,
  },
  helperText: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    lineHeight: 21,
    color: tokens.color.textMuted,
  },
  body: {
    fontFamily: fontFamilies.body,
    fontSize: 16,
    lineHeight: 24,
    color: tokens.color.text,
    marginTop: 4,
  },
  bodySmall: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    lineHeight: 21,
    color: tokens.color.textMuted,
    marginTop: 4,
  },
  cardTitle: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: tokens.color.text,
    marginTop: 4,
  },
  card: {
    backgroundColor: tokens.color.surface,
    borderColor: tokens.color.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: 16,
    gap: 8,
    elevation: 0,
  },
  cardLoading: {
    backgroundColor: tokens.color.accentBackground,
    borderColor: tokens.color.accent,
  },
  cardAccent: {
    backgroundColor: tokens.color.accentBackground,
    borderColor: tokens.color.accent,
  },
  cardWarning: {
    backgroundColor: tokens.color.warningBackground,
    borderColor: tokens.color.warning,
  },
  cardDanger: {
    backgroundColor: tokens.color.dangerBackground,
    borderColor: tokens.color.danger,
  },
  cardSuccess: {
    backgroundColor: tokens.color.successBackground,
    borderColor: tokens.color.success,
  },
  dark: {
    backgroundColor: tokens.color.surfaceDark,
    borderColor: tokens.color.surfaceDark,
  },
  heroDark: {
    backgroundColor: tokens.color.surfaceDark,
    borderRadius: tokens.radius.md,
    padding: 16,
    gap: 8,
    elevation: 0,
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 24,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: tokens.radius.pill,
    gap: 4,
  },
  badgeText: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.1,
  },
  primary: {
    minHeight: 56,
    width: '100%',
    backgroundColor: tokens.color.primary,
    borderRadius: tokens.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    elevation: 0,
  },
  primaryText: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0.1,
    color: tokens.color.textOnPrimary,
  },
  secondary: {
    minHeight: 52,
    width: '100%',
    backgroundColor: tokens.color.surface,
    borderWidth: 1,
    borderColor: tokens.color.border,
    borderRadius: tokens.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    elevation: 0,
  },
  secondarySelected: {
    backgroundColor: tokens.color.primary,
    borderColor: tokens.color.text,
    borderWidth: 2,
  },
  secondaryText: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0.1,
    color: tokens.color.text,
  },
  footerBack: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    backgroundColor: tokens.color.surfaceDark,
    borderRadius: tokens.radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
    elevation: 0,
  },
  footerBackText: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 17,
    lineHeight: 23,
    letterSpacing: 0.1,
    color: tokens.color.textOnDark,
  },
  footerHome: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    backgroundColor: tokens.color.surface,
    borderWidth: 1,
    borderColor: tokens.color.border,
    borderRadius: tokens.radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
    elevation: 0,
  },
  footerHomeText: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 17,
    lineHeight: 23,
    letterSpacing: 0.1,
    color: tokens.color.text,
  },
  textFieldWrapper: {
    borderRadius: tokens.radius.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: tokens.color.border,
    backgroundColor: tokens.color.surface,
    elevation: 0,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: tokens.color.border,
    borderRadius: tokens.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: tokens.color.text,
    fontFamily: fontFamilies.body,
    fontSize: 16,
    lineHeight: 24,
    backgroundColor: tokens.color.surface,
  },
  error: {
    color: tokens.color.danger,
    fontFamily: fontFamilies.body,
    fontSize: 14,
    lineHeight: 21,
  },
  notice: {
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: 16,
    gap: 8,
    elevation: 0,
  },
  status: {
    padding: 12,
    borderWidth: 1,
    borderColor: tokens.color.border,
    borderLeftWidth: tokens.borderWidth.safetyRail,
    borderLeftColor: tokens.color.warning,
    borderRadius: tokens.radius.sm,
    backgroundColor: tokens.color.surface,
    elevation: 0,
  },
  link: { fontFamily: fontFamilies.bodySemiBold, color: tokens.color.accent, marginTop: 8 },
  option: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: tokens.color.border,
    borderRadius: tokens.radius.sm,
    padding: 10,
    justifyContent: 'center',
  },
  selected: {
    borderColor: tokens.color.text,
    borderWidth: 2,
    backgroundColor: tokens.color.primary,
  },
  consent: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 12, minHeight: 60 },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 1,
    borderColor: tokens.color.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
};

export const uiStyles = styles;
