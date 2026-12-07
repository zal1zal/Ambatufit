import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';

export function BrandSignalMark({ size = 148 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 168 168" fill="none">
      {/* Outer industrial octagonal frame */}
      <Polygon
        points="48,12 120,12 156,48 156,120 120,156 48,156 12,120 12,48"
        stroke={tokens.color.surfaceDarkRaised}
        strokeWidth="3"
        fill="#1E282C"
      />
      {/* Corner tech brackets */}
      <Path d="M24 52V24H52" stroke={tokens.color.primary} strokeWidth="3.5" strokeLinecap="square" />
      <Path d="M144 116V144H116" stroke={tokens.color.primary} strokeWidth="3.5" strokeLinecap="square" />
      {/* Inner teal precision ring */}
      <Circle cx="84" cy="84" r="46" stroke={tokens.color.accent} strokeWidth="2.5" strokeDasharray="8 6" />
      {/* Signal yellow medical cross / pulse emblem */}
      <Rect x="75" y="46" width="18" height="76" rx="3" fill={tokens.color.primary} />
      <Rect x="46" y="75" width="76" height="18" rx="3" fill={tokens.color.primary} />
      {/* Center dark core + ECG pulse line */}
      <Circle cx="84" cy="84" r="16" fill={tokens.color.surfaceDark} />
      <Path
        d="M71 84H77L80.5 75L86 93L89.5 84H97"
        stroke={tokens.color.primary}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="84" y1="18" x2="84" y2="28" stroke={tokens.color.mutedOnDark} strokeWidth="2" />
      <Line x1="84" y1="140" x2="84" y2="150" stroke={tokens.color.mutedOnDark} strokeWidth="2" />
    </Svg>
  );
}

export function SplashIntro({ ready, onFinish }) {
  const [stage, setStage] = useState(1);
  const [animDone, setAnimDone] = useState(false);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const markScale = useRef(new Animated.Value(0.62)).current;
  const markOpacity = useRef(new Animated.Value(0)).current;
  const ringPulse = useRef(new Animated.Value(0.9)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(14)).current;
  const progressAnim = useRef(new Animated.Value(0.14)).current;
  const topRailHeight = useRef(new Animated.Value(7)).current;

  useEffect(() => {
    let cancelled = false;
    let t2;
    let t3;
    let tDone;

    AccessibilityInfo?.isReduceMotionEnabled?.()
      .then((reduced) => {
        if (cancelled) return;
        if (reduced) {
          setStage(3);
          setAnimDone(true);
          return;
        }
        // Stage 1: 01 - Signal Ignition (0 -> 650ms)
        Animated.parallel([
          Animated.timing(markOpacity, {
            toValue: 1,
            duration: 480,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(markScale, {
            toValue: 0.86,
            duration: 550,
            easing: Easing.out(Easing.back(1.2)),
            useNativeDriver: true,
          }),
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(textTranslateY, {
            toValue: 0,
            duration: 500,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(progressAnim, {
            toValue: 0.22,
            duration: 580,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]).start();

        // Stage 2: 02 - Logo Assembly (650ms -> 1350ms)
        t2 = setTimeout(() => {
          if (cancelled) return;
          setStage(2);
          Animated.parallel([
            Animated.timing(markScale, {
              toValue: 0.96,
              duration: 550,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.sequence([
              Animated.timing(ringPulse, { toValue: 1.08, duration: 320, useNativeDriver: true }),
              Animated.timing(ringPulse, { toValue: 1.0, duration: 320, useNativeDriver: true }),
            ]),
            Animated.timing(progressAnim, {
              toValue: 0.66,
              duration: 620,
              easing: Easing.inOut(Easing.cubic),
              useNativeDriver: false,
            }),
          ]).start();
        }, 650);

        // Stage 3: 03 - Brand Reveal (1350ms -> 2050ms)
        t3 = setTimeout(() => {
          if (cancelled) return;
          setStage(3);
          Animated.parallel([
            Animated.timing(markScale, {
              toValue: 1.0,
              duration: 420,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(topRailHeight, {
              toValue: 12,
              duration: 420,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: false,
            }),
            Animated.timing(progressAnim, {
              toValue: 1.0,
              duration: 560,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: false,
            }),
          ]).start();
        }, 1350);

        tDone = setTimeout(() => {
          if (!cancelled) setAnimDone(true);
        }, 2100);
      })
      .catch(() => {
        if (!cancelled) setAnimDone(true);
      });

    return () => {
      cancelled = true;
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(tDone);
    };
  }, []);

  useEffect(() => {
    if (!ready || !animDone) return;
    Animated.timing(containerOpacity, {
      toValue: 0,
      duration: 260,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      onFinish?.();
    });
  }, [ready, animDone]);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const primaryStatus = stage === 3 ? 'KESEHATAN LEBIH TERARAH' : 'MEMBANGUN PENGALAMAN';
  const secondaryStatus = stage === 1 ? 'MENGAKTIFKAN IDENTITAS' : 'MENYIAPKAN RUANG PRIBADIMU';

  return (
    <Animated.View
      style={{
        flex: 1,
        backgroundColor: tokens.color.surfaceDark,
        opacity: containerOpacity,
      }}
    >
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1 }}>
        <Animated.View style={{ height: topRailHeight, backgroundColor: tokens.color.primary }} />

        <View
          style={{
            flex: 1,
            width: '100%',
            maxWidth: tokens.layout.contentMaxWidth,
            alignSelf: 'center',
            paddingHorizontal: 24,
            paddingTop: 24,
            paddingBottom: 24,
            justifyContent: 'space-between',
          }}
        >
          {/* Top tech header + industrial right tick */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ gap: 4 }}>
              <Text
                style={{
                  fontFamily: fontFamilies.mono,
                  fontSize: 12,
                  lineHeight: 17,
                  letterSpacing: 0.5,
                  color: tokens.color.primary,
                }}
              >
                AMBATUFIT / SIGNAL SYSTEM
              </Text>
              <Text
                style={{
                  fontFamily: fontFamilies.mono,
                  fontSize: 11,
                  lineHeight: 16,
                  letterSpacing: 0.3,
                  color: tokens.color.mutedOnDark,
                }}
              >
                STAGE 0{stage} / 03
              </Text>
            </View>
            <View style={{ width: 6, height: 48, backgroundColor: tokens.color.primary }} />
          </View>

          {/* Center animated mark & wordmark */}
          <View style={{ alignItems: 'center', gap: 20 }}>
            <Animated.View
              style={{
                opacity: markOpacity,
                transform: [{ scale: Animated.multiply(markScale, ringPulse) }],
              }}
            >
              <BrandSignalMark size={156} />
            </Animated.View>

            <Animated.View
              style={{
                alignItems: 'center',
                gap: 8,
                opacity: textOpacity,
                transform: [{ translateY: textTranslateY }],
              }}
            >
              <Text
                style={{
                  fontFamily: fontFamilies.display,
                  fontSize: 48,
                  lineHeight: 50,
                  letterSpacing: -0.5,
                  color: tokens.color.textOnDark,
                }}
              >
                AMBATUFIT
              </Text>
              <Text
                style={{
                  fontFamily: fontFamilies.mono,
                  fontSize: 12,
                  lineHeight: 17,
                  letterSpacing: 0.5,
                  color: tokens.color.primary,
                  textAlign: 'center',
                }}
              >
                {primaryStatus}
              </Text>
              <Text
                style={{
                  fontFamily: fontFamilies.mono,
                  fontSize: 11,
                  lineHeight: 16,
                  letterSpacing: 0.3,
                  color: tokens.color.mutedOnDark,
                  textAlign: 'center',
                  marginTop: 12,
                }}
              >
                {secondaryStatus}
              </Text>
            </Animated.View>
          </View>

          {/* Bottom tech loading rail & baseline */}
          <View style={{ gap: 16 }}>
            <View
              style={{
                height: 4,
                width: '100%',
                backgroundColor: tokens.color.surfaceDarkRaised,
                overflow: 'hidden',
              }}
            >
              <Animated.View
                style={{
                  height: '100%',
                  width: progressWidth,
                  backgroundColor: tokens.color.primary,
                }}
              />
            </View>

            <View style={{ height: 1, backgroundColor: tokens.color.mutedOnDark, opacity: 0.4 }} />

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <Text
                style={{
                  fontFamily: fontFamilies.mono,
                  fontSize: 11,
                  lineHeight: 16,
                  letterSpacing: 0.3,
                  color: tokens.color.mutedOnDark,
                }}
              >
                PERSONAL HEALTH INTELLIGENCE
              </Text>
              <Text
                style={{
                  fontFamily: fontFamilies.mono,
                  fontSize: 11,
                  lineHeight: 16,
                  letterSpacing: 0.3,
                  color: tokens.color.mutedOnDark,
                }}
              >
                EST. 2026 / ID-ID
              </Text>
            </View>
          </View>
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}

export default SplashIntro;
