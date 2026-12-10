import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import { PrimaryButton } from '../components/UI';
import { BrandSignalMark } from '../components/SplashIntro';

export function WelcomeScreen({ navigation }) {
  const isWeb = Platform.OS === 'web';
  const heroFade = useRef(new Animated.Value(isWeb ? 1 : 0)).current;
  const heroSlide = useRef(new Animated.Value(isWeb ? 0 : 16)).current;
  const ctaFade = useRef(new Animated.Value(isWeb ? 1 : 0)).current;
  const ctaSlide = useRef(new Animated.Value(isWeb ? 0 : 20)).current;

  useEffect(() => {
    if (isWeb) return;
    Animated.stagger(140, [
      Animated.parallel([
        Animated.timing(heroFade, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(heroSlide, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(ctaFade, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ctaSlide, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [isWeb]);

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={{ flex: 1, backgroundColor: tokens.color.background }}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          width: '100%',
          maxWidth: tokens.layout.contentMaxWidth,
          alignSelf: 'center',
        }}
      >
        {/* Top Charcoal Editorial Hero (Figma 43:1407) */}
        <View style={{ backgroundColor: tokens.color.surfaceDark }}>
          <View style={{ height: 10, backgroundColor: tokens.color.primary }} />
          <Animated.View
            style={{
              paddingHorizontal: 24,
              paddingTop: 24,
              paddingBottom: 28,
              gap: 18,
              opacity: heroFade,
              transform: [{ translateY: heroSlide }],
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text
                  style={{
                    fontFamily: fontFamilies.displaySemiBold,
                    fontSize: 22,
                    lineHeight: 26,
                    color: tokens.color.primary,
                  }}
                >
                  AmbatuFit
                </Text>
                <View style={{ width: 3, height: 48, backgroundColor: tokens.color.primary, marginTop: 10 }} />
              </View>
              <BrandSignalMark size={118} />
            </View>

            <View style={{ height: 1, backgroundColor: tokens.color.surfaceDarkRaised }} />

            <View style={{ gap: 4 }}>
              <Text
                style={{
                  fontFamily: fontFamilies.display,
                  fontSize: 48,
                  lineHeight: 50,
                  letterSpacing: -0.5,
                  color: tokens.color.textOnDark,
                }}
              >
                KENALI GEJALAMU.
              </Text>
              <Text
                style={{
                  fontFamily: fontFamilies.display,
                  fontSize: 48,
                  lineHeight: 50,
                  letterSpacing: -0.5,
                  color: tokens.color.primary,
                }}
              >
                PANTAU PROGRES.
              </Text>
            </View>

            <Text
              style={{
                fontFamily: fontFamilies.body,
                fontSize: 16,
                lineHeight: 24,
                color: tokens.color.textOnDark,
              }}
            >
              Informasi awal, panduan kesehatan, dan tindak lanjut dalam satu tempat.
            </Text>

            <View
              style={{
                backgroundColor: tokens.color.surfaceDarkRaised,
                borderRadius: tokens.radius.sm,
                padding: 14,
                gap: 6,
              }}
            >
              <Text
                style={{
                  fontFamily: fontFamilies.body,
                  fontSize: 14,
                  lineHeight: 21,
                  color: tokens.color.textOnDark,
                }}
              >
                Penilaian awal bersifat informatif, bukan diagnosis medis.
              </Text>
            </View>
          </Animated.View>
        </View>

        {/* Bottom Light Editorial CTA Panel */}
        <Animated.View
          style={{
            flex: 1,
            backgroundColor: tokens.color.background,
            paddingHorizontal: 24,
            paddingTop: 24,
            paddingBottom: 32,
            gap: 12,
            justifyContent: 'space-between',
            opacity: ctaFade,
            transform: [{ translateY: ctaSlide }],
          }}
        >
          <View style={{ gap: 8 }}>
            <Text
              style={{
                fontFamily: fontFamilies.bodySemiBold,
                fontSize: 18,
                lineHeight: 24,
                color: tokens.color.text,
              }}
            >
              Mulai kelola kesehatanmu
            </Text>
            <Text
              style={{
                fontFamily: fontFamilies.body,
                fontSize: 14,
                lineHeight: 21,
                color: tokens.color.textMuted,
              }}
            >
              Masuk untuk menyimpan riwayat dan mengakses layanan kesehatan personal secara aman.
            </Text>
          </View>

          <View style={{ gap: 12, marginTop: 8 }}>
            <PrimaryButton
              title="Masuk ke Akun"
              onPress={() => navigation.navigate(ROUTES.Login)}
            />
            <Text
              style={{
                fontFamily: fontFamilies.body,
                fontSize: 13,
                lineHeight: 18,
                color: tokens.color.textMuted,
                textAlign: 'center',
              }}
            >
              Privasi & keamanan data terjaga
            </Text>
          </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default WelcomeScreen;
