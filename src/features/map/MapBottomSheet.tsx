import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { forwardRef, useMemo, useState } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { EmptyState } from '@/features/map/filterIncidents';
import { ServicesListPanel } from '@/features/map/ServicesListPanel';
import { TeamListPanel } from '@/features/map/TeamListPanel';
import { ThreatsListPanel } from '@/features/map/ThreatsListPanel';
import type { EmergencyService } from '@/types/services';
import type { ThreatIncident } from '@/types/threat';
import { useThemeColors } from '@/theme/useThemeColors';

export type SheetTab = 'threats' | 'services' | 'team';

type Props = {
  kindCounts: { official: number; realtime_intel: number; team: number };
  filteredIncidents: ThreatIncident[];
  teamReports: ThreatIncident[];
  emptyState: EmptyState | null;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectThreat: (incident: ThreatIncident) => void;
  services: EmergencyService[];
  attribution: string;
  onTeamResolved?: () => void;
  onIndexChange?: (index: number) => void;
  onOpenCardOnMap?: (lat: number, lng: number) => void;
  onShareService?: (service: EmergencyService) => void;
  unreadCount?: number;
  /** Clears the trailing edge so the 911 button is not on top of Team. */
  tabRowPaddingRight?: number;
  tabMinHeight?: number;
};

export const MapBottomSheet = forwardRef<BottomSheet, Props>(function MapBottomSheet(
  {
    kindCounts,
    filteredIncidents,
    teamReports,
    emptyState,
    refreshing,
    onRefresh,
    onSelectThreat,
    services,
    attribution,
    onTeamResolved,
    onIndexChange,
    onOpenCardOnMap,
    onShareService,
    unreadCount = 0,
    tabRowPaddingRight,
    tabMinHeight,
  },
  ref,
) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<SheetTab>('threats');
  const [snapIndex, setSnapIndex] = useState(0);
  const snapPoints = useMemo(() => [88 + insets.bottom, '48%', '88%'], [insets.bottom]);
  const peekOnly = snapIndex === 0;
  const chatVisible = tab === 'team' && snapIndex > 0;
  const panelHeight = useMemo(() => {
    const fraction = snapIndex >= 2 ? 0.88 : 0.48;
    const windowHeight = Dimensions.get('window').height;
    // Handle, tabs, and the tab bar that overlays the bottom of the sheet.
    return Math.max(180, Math.round(windowHeight * fraction - 160 - insets.bottom));
  }, [insets.bottom, snapIndex]);

  return (
    <BottomSheet
      ref={ref}
      index={1}
      snapPoints={snapPoints}
      onChange={(index) => {
        setSnapIndex(index);
        onIndexChange?.(index);
      }}
      enablePanDownToClose={false}
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      handleIndicatorStyle={{ backgroundColor: colors.border }}
      backgroundStyle={{ backgroundColor: colors.surface }}
    >
      <View style={[styles.tabs, tabRowPaddingRight ? { paddingRight: tabRowPaddingRight } : null]}>
        {(['threats', 'services', 'team'] as SheetTab[]).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            style={[
              styles.tab,
              {
                backgroundColor: tab === t ? colors.tint : colors.background,
                borderColor: colors.border,
                minHeight: tabMinHeight,
              },
            ]}
          >
            <Text style={{ color: tab === t ? '#fff' : colors.text, fontWeight: '700' }}>
              {t === 'threats' ? 'Threats' : t === 'services' ? 'Services' : 'Team'}
              {t === 'team' && unreadCount > 0 ? ` (${unreadCount})` : ''}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'team' && !peekOnly ? (
        <TeamListPanel
          teamReports={teamReports}
          onResolved={onTeamResolved}
          chatVisible={chatVisible}
          unreadCount={unreadCount}
          onOpenCard={onOpenCardOnMap}
          sheetScroll
          panelHeight={panelHeight}
        />
      ) : (
        <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>
          {tab === 'threats' ? (
            <ThreatsListPanel
              incidents={filteredIncidents}
              kindCounts={kindCounts}
              emptyState={emptyState}
              refreshing={refreshing}
              onRefresh={onRefresh}
              onSelect={onSelectThreat}
              peekOnly={peekOnly}
            />
          ) : null}
          {tab === 'services' ? (
            <ServicesListPanel
              services={services}
              attribution={attribution}
              peekOnly={peekOnly}
              onShare={onShareService}
            />
          ) : null}
          {tab === 'team' ? (
            <TeamListPanel teamReports={teamReports} peekOnly unreadCount={unreadCount} />
          ) : null}
        </BottomSheetScrollView>
      )}
    </BottomSheet>
  );
});

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
