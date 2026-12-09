import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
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
  const totalPages = Math.max(1, Math.ceil(items.length / safePageSize));
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  const pageItems = useMemo(() => {
    const start = page * safePageSize;
    return items.slice(start, start + safePageSize);
  }, [items, page, safePageSize]);

  const emptySlots = Math.max(0, safePageSize - pageItems.length);
  const canPrev = page > 0;
  const canNext = page < totalPages - 1;

  return (
    <View style={{ gap: 8, marginTop: 4 }} testID="paged-shortcut-grid">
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
            onPress={() => setPage((p) => Math.max(0, p - 1))}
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
            onPress={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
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

      <View
        style={{
          flexDirection: 'row',
          gap: isCompact ? 8 : 10,
          width: '100%',
        }}
      >
        {pageItems.map((item) => {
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
          <View key={`empty-slot-${idx}`} style={{ flex: 1 }} />
        ))}
      </View>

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
                onPress={() => setPage(idx)}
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
