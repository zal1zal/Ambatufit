import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import { uiStyles as styles } from './UI';

export function PagedShortcutGrid({
  title = 'Akses cepat',
  items = [],
  pageSize = 4,
  onSelectItem,
  isCompact = false,
}) {
  const safePageSize = Math.max(1, Number(pageSize) || 4);
  const pages = useMemo(() => {
    const chunks = [];
    for (let i = 0; i < items.length; i += safePageSize) {
      chunks.push(items.slice(i, i + safePageSize));
    }
    return chunks.length ? chunks : [[]];
  }, [items, safePageSize]);

  const totalPages = pages.length;
  const [page, setPage] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  const goToPage = (nextIndex) => {
    const clamped = Math.max(0, Math.min(totalPages - 1, nextIndex));
    setPage(clamped);
    if (containerWidth > 0 && scrollRef.current?.scrollTo) {
      scrollRef.current.scrollTo({ x: clamped * containerWidth, animated: true });
    }
  };

  const handleMomentumEnd = (event) => {
    if (containerWidth <= 0) return;
    const offsetX = event?.nativeEvent?.contentOffset?.x || 0;
    const nextIdx = Math.round(offsetX / containerWidth);
    const clamped = Math.max(0, Math.min(totalPages - 1, nextIdx));
    if (clamped !== page) setPage(clamped);
  };

  const canPrev = page > 0;
  const canNext = page < totalPages - 1;

  const renderPageRow = (chunk, pageIdx) => {
    const emptySlots = Math.max(0, safePageSize - chunk.length);
    return (
      <View
        key={`shortcut-page-${pageIdx}`}
        style={{
          flexDirection: 'row',
          gap: isCompact ? 8 : 10,
          width: containerWidth > 0 ? containerWidth : '100%',
        }}
      >
        {chunk.map((item) => {
          const Icon = item.icon;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => {
                if (item.onPress) item.onPress();
                else if (onSelectItem) onSelectItem(item);
              }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 84,
                alignItems: 'center',
                justifyContent: 'flex-start',
                paddingTop: 4,
                gap: 6,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <View
                style={{
                  width: 54,
                  height: 48,
                  borderRadius: tokens.radius.md,
                  borderWidth: 1,
                  borderColor: tokens.color.border,
                  backgroundColor: tokens.color.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {Icon ? <Icon width={24} color={tokens.color.text} /> : null}
              </View>
              <Text
                numberOfLines={2}
                style={{
                  fontFamily: fontFamilies.bodyMedium,
                  fontSize: 13,
                  lineHeight: 17,
                  letterSpacing: 0.1,
                  color: tokens.color.text,
                  textAlign: 'center',
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
        {Array.from({ length: emptySlots }).map((_, idx) => (
          <View key={`empty-slot-${pageIdx}-${idx}`} style={{ flex: 1 }} />
        ))}
      </View>
    );
  };

  return (
    <View
      style={{ gap: 8, marginTop: 4 }}
      testID="paged-shortcut-grid"
      onLayout={(e) => {
        const w = Math.floor(e?.nativeEvent?.layout?.width || 0);
        if (w > 0 && w !== containerWidth) {
          setContainerWidth(w);
        }
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Text style={styles.sectionTitle}>{title}</Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sebelumnya"
            accessibilityState={{ disabled: !canPrev }}
            disabled={!canPrev}
            hitSlop={8}
            onPress={() => goToPage(page - 1)}
            style={({ pressed }) => ({
              minWidth: 44,
              minHeight: 44,
              borderRadius: tokens.radius.sm,
              borderWidth: 1,
              borderColor: canPrev ? tokens.color.accent : tokens.color.border,
              backgroundColor: canPrev ? tokens.color.surface : tokens.color.background,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Text
              style={{
                fontFamily: fontFamilies.monoMedium,
                fontSize: 14,
                lineHeight: 16,
                color: canPrev ? tokens.color.accent : tokens.color.textMuted,
              }}
            >
              ‹
            </Text>
          </Pressable>

          <Text
            testID="shortcut-page-indicator"
            accessibilityLabel={`Halaman ${page + 1} dari ${totalPages}`}
            style={{
              fontFamily: fontFamilies.monoMedium,
              fontSize: 12,
              lineHeight: 17,
              letterSpacing: 0.5,
              color: tokens.color.text,
              minWidth: 34,
              textAlign: 'center',
            }}
          >
            {page + 1} / {totalPages}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Berikutnya"
            accessibilityState={{ disabled: !canNext }}
            disabled={!canNext}
            hitSlop={8}
            onPress={() => goToPage(page + 1)}
            style={({ pressed }) => ({
              minWidth: 44,
              minHeight: 44,
              borderRadius: tokens.radius.sm,
              borderWidth: 1,
              borderColor: canNext ? tokens.color.accent : tokens.color.border,
              backgroundColor: canNext ? tokens.color.surface : tokens.color.background,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Text
              style={{
                fontFamily: fontFamilies.monoMedium,
                fontSize: 14,
                lineHeight: 16,
                color: canNext ? tokens.color.accent : tokens.color.textMuted,
              }}
            >
              ›
            </Text>
          </Pressable>
        </View>
      </View>

      {containerWidth > 0 ? (
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          snapToInterval={containerWidth}
          snapToAlignment="start"
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          onMomentumScrollEnd={handleMomentumEnd}
        >
          {pages.map((chunk, idx) => renderPageRow(chunk, idx))}
        </ScrollView>
      ) : (
        renderPageRow(pages[page] || [], page)
      )}

      {totalPages > 1 ? (
        <View
          accessibilityRole="adjustable"
          accessibilityLabel={`Halaman pintasan ${page + 1} dari ${totalPages}`}
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 10,
            marginTop: 2,
          }}
        >
          {Array.from({ length: totalPages }).map((_, idx) => {
            const active = idx === page;
            return (
              <Pressable
                key={`dot-${idx}`}
                accessibilityRole="button"
                accessibilityLabel={`Ke halaman ${idx + 1}`}
                hitSlop={16}
                onPress={() => goToPage(idx)}
                style={{
                  width: active ? 18 : 6,
                  height: 6,
                  borderRadius: tokens.radius.pill,
                  backgroundColor: active ? tokens.color.accent : tokens.color.border,
                }}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export default PagedShortcutGrid;
