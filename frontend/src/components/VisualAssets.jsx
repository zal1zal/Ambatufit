import React, { useState } from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, SvgUri, Text as SvgText } from 'react-native-svg';
import { tokens } from '../theme/tokens';

/**
 * Verified remote free-license photos (StockSnap CC0, 0 watermark) and
 * editorial illustrations (unDraw Open Source License), loaded on-demand
 * without bundling large image binaries on device.
 * Every visual wraps an inline fallback so offline/slow networks never show
 * broken boxes or cause layout shifts.
 */
export const REMOTE_PHOTOS = Object.freeze({
  gymBanner: 'https://cdn.stocksnap.io/img-thumbs/960w/SRWV8BAHE6.jpg',
  gymThumb: 'https://cdn.stocksnap.io/img-thumbs/960w/QP7WI19WFG.jpg',
  nutritionBowl: 'https://cdn.stocksnap.io/img-thumbs/960w/28VMIPXPQ4.jpg',
  nutritionSalad: 'https://cdn.stocksnap.io/img-thumbs/960w/NI4QYAXHA0.jpg',
  nutritionProtein: 'https://cdn.stocksnap.io/img-thumbs/960w/34LMASJHCT.jpg',
  nutritionDrink: 'https://cdn.stocksnap.io/img-thumbs/960w/HWFUPZEHMO.jpg',
  medTablets: 'https://cdn.stocksnap.io/img-thumbs/960w/TPI078T0IS.jpg',
  medCapsules: 'https://cdn.stocksnap.io/img-thumbs/960w/S5WGVL18A9.jpg',
  proDoctor: 'https://cdn.stocksnap.io/img-thumbs/960w/KN1OCKC4Y2.jpg',
  proDietitian: 'https://cdn.stocksnap.io/img-thumbs/960w/UEN75CX6KA.jpg',
});

export const REMOTE_ILLUSTRATIONS = Object.freeze({
  bannerSymptom: 'https://cdn.undraw.co/illustration/doctors-orders_a8sv.svg',
  bannerNutrition: 'https://cdn.undraw.co/illustration/breakfast-together_vev0.svg',
  bannerProgress: 'https://cdn.undraw.co/illustration/fitness-tracker_iedm.svg',
  emptyBookings: 'https://cdn.undraw.co/illustration/online-calendar_iz1q.svg',
  emptyHistory: 'https://cdn.undraw.co/illustration/data-input_whqw.svg',
});

const IS_TEST_ENV = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';

export function extractImageUrl(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const candidates = [
    obj.imageUrl,
    obj.image_url,
    obj.imageFrontUrl,
    obj.image_front_url,
    obj.thumbnailUrl,
    obj.thumbnail_url,
    obj.photoUrl,
    obj.photo_url,
    obj.avatarUrl,
    obj.avatar_url,
    obj.image,
    Array.isArray(obj.photos)
      ? typeof obj.photos[0] === 'string'
        ? obj.photos[0]
        : obj.photos[0]?.url
      : null,
  ];
  for (const raw of candidates) {
    if (typeof raw === 'string' && /^https?:\/\/\S+/i.test(raw.trim())) {
      return raw.trim();
    }
  }
  return null;
}

export function SafeVisualImage({
  uri,
  fallbackUri = null,
  width = 56,
  height = 56,
  borderRadius = tokens.radius.sm,
  fallback = null,
  accessibilityLabel,
  style,
}) {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [secondaryFailed, setSecondaryFailed] = useState(false);

  const validPrimary =
    typeof uri === 'string' && /^https?:\/\/\S+/i.test(uri.trim()) ? uri.trim() : null;
  const validFallback =
    typeof fallbackUri === 'string' && /^https?:\/\/\S+/i.test(fallbackUri.trim())
      ? fallbackUri.trim()
      : null;

  const activeUri =
    validPrimary && !primaryFailed
      ? validPrimary
      : validFallback && !secondaryFailed
        ? validFallback
        : null;

  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          width,
          height,
          borderRadius,
          borderWidth: 1,
          borderColor: tokens.color.border,
          backgroundColor: tokens.color.background,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        },
        style,
      ]}
    >
      {fallback}
      {activeUri ? (
        <Image
          source={{ uri: activeUri }}
          resizeMode="cover"
          onError={() => {
            if (validPrimary && !primaryFailed) setPrimaryFailed(true);
            else setSecondaryFailed(true);
          }}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
          }}
        />
      ) : null}
    </View>
  );
}

function SafeRemoteIllustration({ uri, width, height, fallback, style }) {
  const [failed, setFailed] = useState(false);
  const canLoadUri = !IS_TEST_ENV && !failed && typeof SvgUri === 'function' && Boolean(uri);
  return (
    <View
      style={[
        {
          width,
          height,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          flexShrink: 0,
        },
        style,
      ]}
    >
      {canLoadUri ? (
        <SvgUri
          uri={uri}
          width={width}
          height={height}
          onError={() => setFailed(true)}
        />
      ) : (
        fallback
      )}
    </View>
  );
}

export function MedicationCategoryMark({ category, registrationNumber, size = 16 }) {
  const reg = String(registrationNumber || '').trim().toUpperCase();
  const cat = String(category || '').trim().toLowerCase();

  let fill = '#16A34A'; // Obat Bebas (Hijau)
  let showK = false;
  if (cat === 'obat_keras' || reg.startsWith('DKL') || reg.startsWith('GKL')) {
    fill = '#DC2626';
    showK = true;
  } else if (cat === 'obat_bebas_terbatas' || reg.startsWith('DTL') || reg.startsWith('GTL')) {
    fill = '#2563EB';
  } else if (cat === 'obat_bebas' || reg.startsWith('DBL') || reg.startsWith('GBL')) {
    fill = '#16A34A';
  } else if (cat === 'suplemen' || reg.startsWith('SD') || reg.startsWith('SI')) {
    fill = tokens.color.accent;
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" accessibilityElementsHidden>
      <Circle cx="9" cy="9" r="7.5" fill={fill} stroke={tokens.color.text} strokeWidth="1.5" />
      {showK ? (
        <SvgText
          x="9"
          y="12.5"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill={tokens.color.text}
        >
          K
        </SvgText>
      ) : null}
    </Svg>
  );
}

function detectDosageKind(dosageForm = '', name = '') {
  const hay = `${dosageForm || ''} ${name || ''}`.toLowerCase();
  if (/sirup|syrup|suspensi|elixir|cair|tetes|drop|solution|oral liquid/.test(hay)) return 'syrup';
  if (/kapsul|capsule|softgel/.test(hay)) return 'capsule';
  if (/salep|krim|cream|gel|ointment|topical|balsem|lotion/.test(hay)) return 'ointment';
  return 'tablet';
}

export function DosageFormVisual({ dosageForm, name, imageUrl, size = 52 }) {
  const kind = detectDosageKind(dosageForm, name);
  const photoUri = kind === 'capsule' ? REMOTE_PHOTOS.medCapsules : REMOTE_PHOTOS.medTablets;

  const fallback = (
    <Svg width={size * 0.68} height={size * 0.68} viewBox="0 0 36 36" accessibilityElementsHidden>
      {kind === 'syrup' ? (
        <>
          <Rect x="13" y="4" width="10" height="4" rx="1.5" fill={tokens.color.text} />
          <Path
            d="M14 8h8v3.5l4 3.5v14a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V15l4-3.5V8z"
            fill={tokens.color.surface}
            stroke={tokens.color.text}
            strokeWidth="1.8"
          />
          <Rect x="12" y="18" width="12" height="8" rx="1.5" fill={tokens.color.accentBackground} stroke={tokens.color.accent} strokeWidth="1.2" />
          <Line x1="15" y1="22" x2="21" y2="22" stroke={tokens.color.accent} strokeWidth="1.6" strokeLinecap="round" />
          <Line x1="18" y1="19.5" x2="18" y2="24.5" stroke={tokens.color.accent} strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : kind === 'capsule' ? (
        <>
          <Path
            d="M11 25a6 6 0 0 1 0-8.5l6.5-6.5a6 6 0 0 1 8.5 8.5L19.5 25a6 6 0 0 1-8.5 0z"
            fill={tokens.color.surface}
            stroke={tokens.color.text}
            strokeWidth="1.8"
          />
          <Path
            d="M17.5 10a6 6 0 0 1 8.5 8.5L22.2 22.3l-8.5-8.5L17.5 10z"
            fill={tokens.color.primary}
            stroke={tokens.color.text}
            strokeWidth="1.6"
          />
        </>
      ) : kind === 'ointment' ? (
        <>
          <Rect x="24" y="6" width="5" height="6" rx="1" transform="rotate(45 26.5 9)" fill={tokens.color.text} />
          <Path
            d="M8 24l13-13 5 5-13 13-6 1 1-6z"
            fill={tokens.color.surface}
            stroke={tokens.color.text}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <Circle cx="15" cy="15" r="8" fill={tokens.color.surface} stroke={tokens.color.text} strokeWidth="1.8" />
          <Line x1="10" y1="15" x2="20" y2="15" stroke={tokens.color.text} strokeWidth="1.6" strokeLinecap="round" />
          <Circle cx="24" cy="24" r="6" fill={tokens.color.primary} stroke={tokens.color.text} strokeWidth="1.8" />
        </>
      )}
    </Svg>
  );

  // For syrup & ointment keep the crisp dosage-form icon so users don't confuse bottles/tubes with pills.
  if (!imageUrl && (kind === 'syrup' || kind === 'ointment')) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: tokens.radius.sm,
          borderWidth: 1,
          borderColor: tokens.color.border,
          backgroundColor: tokens.color.background,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {fallback}
      </View>
    );
  }

  return (
    <SafeVisualImage
      uri={imageUrl}
      fallbackUri={photoUri}
      width={size}
      height={size}
      fallback={fallback}
    />
  );
}

function detectNutritionKind(name = '', category = '') {
  const hay = `${name || ''} ${category || ''}`.toLowerCase();
  if (/vitamin|suplemen|omega|zinc|kalsium|magnesium|probiotik|elektrolit|oralit/.test(hay)) return 'supplement';
  if (/susu|milk|yogurt|kopi|teh|jus|air|minuman|drink|latte|whey|smoothie/.test(hay)) return 'drink';
  if (/ayam|daging|ikan|telur|tempe|tahu|protein|tuna|salmon|udang|beef|chicken/.test(hay)) return 'protein';
  if (/sayur|buah|apel|pisang|bayam|brokoli|salad|alpukat|fruit|veggie/.test(hay)) return 'produce';
  return 'grain';
}

export function NutritionCategoryVisual({ name, category, imageUrl, size = 56 }) {
  const kind = detectNutritionKind(name, category);
  const categoryPhoto =
    kind === 'supplement'
      ? REMOTE_PHOTOS.medCapsules
      : kind === 'drink'
        ? REMOTE_PHOTOS.nutritionDrink
        : kind === 'protein'
          ? REMOTE_PHOTOS.nutritionProtein
          : kind === 'produce'
            ? REMOTE_PHOTOS.nutritionSalad
            : REMOTE_PHOTOS.nutritionBowl;

  const fallback = (
    <Svg width={size * 0.68} height={size * 0.68} viewBox="0 0 36 36" accessibilityElementsHidden>
      <Path
        d="M7 18h22a11 11 0 0 1-22 0z"
        fill={tokens.color.surface}
        stroke={tokens.color.text}
        strokeWidth="1.8"
      />
      <Path d="M11 15c2-4 5-6 7-6s5 2 7 6" fill={tokens.color.primary} stroke={tokens.color.text} strokeWidth="1.6" />
    </Svg>
  );

  return (
    <SafeVisualImage
      uri={imageUrl}
      fallbackUri={categoryPhoto}
      width={size}
      height={size}
      fallback={fallback}
    />
  );
}

export function GymEditorialVisual({ imageUrl, variant = 'thumb', width = 56, height = 56 }) {
  const photoFallback = variant === 'banner' ? REMOTE_PHOTOS.gymBanner : REMOTE_PHOTOS.gymThumb;

  if (variant === 'banner') {
    const bannerFallback = (
      <Svg width="100%" height={height} viewBox="0 0 320 108" preserveAspectRatio="xMidYMid slice" accessibilityElementsHidden>
        <Rect x="0" y="0" width="320" height="108" fill={tokens.color.surfaceDark} />
        <Rect x="96" y="49" width="128" height="10" rx="3" fill={tokens.color.primary} />
        <Rect x="78" y="34" width="16" height="40" rx="3" fill={tokens.color.surface} />
        <Rect x="226" y="34" width="16" height="40" rx="3" fill={tokens.color.surface} />
      </Svg>
    );
    return (
      <SafeVisualImage
        uri={imageUrl}
        fallbackUri={photoFallback}
        width="100%"
        height={height}
        borderRadius={tokens.radius.md}
        fallback={bannerFallback}
      />
    );
  }

  const thumbFallback = (
    <Svg width={width * 0.7} height={height * 0.7} viewBox="0 0 36 36" accessibilityElementsHidden>
      <Rect x="2" y="2" width="32" height="32" rx="6" fill={tokens.color.surfaceDark} />
      <Rect x="11" y="16" width="14" height="4" rx="1.5" fill={tokens.color.primary} />
      <Rect x="8" y="11" width="4" height="14" rx="1.5" fill={tokens.color.surface} />
      <Rect x="24" y="11" width="4" height="14" rx="1.5" fill={tokens.color.surface} />
    </Svg>
  );

  return (
    <SafeVisualImage
      uri={imageUrl}
      fallbackUri={photoFallback}
      width={width}
      height={height}
      fallback={thumbFallback}
    />
  );
}

export function ProfessionalAvatar({ specialty, avatarUrl, size = 50 }) {
  const isDietitian = String(specialty || '').toLowerCase() === 'dietitian';
  const bg = isDietitian ? tokens.color.warningBackground : tokens.color.accentBackground;
  const ring = isDietitian ? tokens.color.text : tokens.color.accent;
  const portraitUri = isDietitian ? REMOTE_PHOTOS.proDietitian : REMOTE_PHOTOS.proDoctor;

  const fallback = (
    <View
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size * 0.68} height={size * 0.68} viewBox="0 0 36 36" accessibilityElementsHidden>
        <Circle cx="18" cy="12" r="5.5" fill={tokens.color.surface} stroke={ring} strokeWidth="1.8" />
        <Path
          d="M8 29c1.5-5.5 5-8 10-8s8.5 2.5 10 8"
          fill={tokens.color.surface}
          stroke={ring}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );

  return (
    <SafeVisualImage
      uri={avatarUrl}
      fallbackUri={portraitUri}
      width={size}
      height={size}
      borderRadius={size / 2}
      fallback={fallback}
      style={{ borderColor: ring, borderWidth: 1.5 }}
    />
  );
}

export function OrganSystemVisual({ icdCode, size = 48 }) {
  const prefix = String(icdCode || '').trim().toUpperCase()[0] || '';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: tokens.radius.sm,
        borderWidth: 1,
        borderColor: tokens.color.border,
        backgroundColor: tokens.color.accentBackground,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <Svg width={size * 0.68} height={size * 0.68} viewBox="0 0 36 36" accessibilityElementsHidden>
        {prefix === 'I' ? (
          <>
            <Path
              d="M18 29s-10-6.2-10-13.2A5.8 5.8 0 0 1 18 11a5.8 5.8 0 0 1 10 4.8C28 22.8 18 29 18 29z"
              fill={tokens.color.surface}
              stroke={tokens.color.accent}
              strokeWidth="1.8"
            />
            <Path d="M12 18h3l1.5-3 2.5 6 1.5-3H24" fill="none" stroke={tokens.color.text} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : prefix === 'J' ? (
          <>
            <Line x1="18" y1="7" x2="18" y2="17" stroke={tokens.color.accent} strokeWidth="2" strokeLinecap="round" />
            <Path d="M16 14c-4 1-7 5-7 11 0 2 1.5 3 3.5 3 2.5 0 3.5-2 3.5-5v-9z" fill={tokens.color.surface} stroke={tokens.color.accent} strokeWidth="1.8" />
            <Path d="M20 14c4 1 7 5 7 11 0 2-1.5 3-3.5 3-2.5 0-3.5-2-3.5-5v-9z" fill={tokens.color.surface} stroke={tokens.color.accent} strokeWidth="1.8" />
          </>
        ) : prefix === 'K' ? (
          <Path
            d="M14 8v6c0 3-5 4-5 9a7 7 0 0 0 14 0c0-3 3-4 3-7 0-3-2.5-5-5.5-5-2 0-3.5 1-3.5 3"
            fill={tokens.color.surface}
            stroke={tokens.color.accent}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        ) : prefix === 'E' ? (
          <>
            <Circle cx="18" cy="18" r="9" fill={tokens.color.surface} stroke={tokens.color.accent} strokeWidth="1.8" />
            <Circle cx="18" cy="18" r="3.5" fill={tokens.color.primary} stroke={tokens.color.text} strokeWidth="1.5" />
          </>
        ) : (
          <>
            <Rect x="7" y="7" width="22" height="22" rx="5" fill={tokens.color.surface} stroke={tokens.color.accent} strokeWidth="1.8" />
            <Line x1="13" y1="18" x2="23" y2="18" stroke={tokens.color.accent} strokeWidth="2.4" strokeLinecap="round" />
            <Line x1="18" y1="13" x2="18" y2="23" stroke={tokens.color.accent} strokeWidth="2.4" strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
}

export function BannerAccentVisual({ kind = 'symptom', size = 68 }) {
  const remoteUri =
    kind === 'symptom'
      ? REMOTE_ILLUSTRATIONS.bannerSymptom
      : kind === 'nutrition'
        ? REMOTE_ILLUSTRATIONS.bannerNutrition
        : REMOTE_ILLUSTRATIONS.bannerProgress;

  const fallback = (
    <Svg width={size * 0.68} height={size * 0.68} viewBox="0 0 36 36" accessibilityElementsHidden>
      {kind === 'symptom' ? (
        <>
          <Circle cx="18" cy="18" r="12" fill="none" stroke={tokens.color.accent} strokeWidth="1.8" />
          <Path d="M9 18h5l2.5-6 3.5 12 2.5-6H27" fill="none" stroke={tokens.color.accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : kind === 'nutrition' ? (
        <>
          <Path d="M8 26c1.5-10 8-17 19-17 0 10-7 17-19 17z" fill={tokens.color.accentBackground} stroke={tokens.color.accent} strokeWidth="1.8" />
          <Path d="M8 26L21 13" stroke={tokens.color.accent} strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : (
        <>
          <Rect x="7" y="19" width="5" height="10" rx="1.5" fill={tokens.color.accentBackground} stroke={tokens.color.accent} strokeWidth="1.5" />
          <Rect x="15.5" y="13" width="5" height="16" rx="1.5" fill={tokens.color.primary} stroke={tokens.color.text} strokeWidth="1.5" />
          <Rect x="24" y="8" width="5" height="21" rx="1.5" fill={tokens.color.accent} />
        </>
      )}
    </Svg>
  );

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: tokens.radius.md,
        padding: 6,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tokens.color.surface,
        borderWidth: 1,
        borderColor: kind === 'symptom' ? tokens.color.primary : tokens.color.border,
        flexShrink: 0,
      }}
    >
      <SafeRemoteIllustration
        uri={remoteUri}
        width={size - 12}
        height={size - 12}
        fallback={fallback}
      />
    </View>
  );
}

export function EmptyStateIllustration({ kind = 'bookings', size = 124 }) {
  const remoteUri =
    kind === 'history' ? REMOTE_ILLUSTRATIONS.emptyHistory : REMOTE_ILLUSTRATIONS.emptyBookings;

  const fallback = (
    <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 48 48" accessibilityElementsHidden>
      <Rect x="8" y="10" width="32" height="30" rx="5" fill={tokens.color.surface} stroke={tokens.color.border} strokeWidth="2" />
      <Line x1="8" y1="18" x2="40" y2="18" stroke={tokens.color.accent} strokeWidth="2" />
      <Circle cx="24" cy="29" r="5" fill={tokens.color.primary} stroke={tokens.color.text} strokeWidth="1.5" />
    </Svg>
  );

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 8 }}>
      <SafeRemoteIllustration uri={remoteUri} width={size} height={size} fallback={fallback} />
    </View>
  );
}
