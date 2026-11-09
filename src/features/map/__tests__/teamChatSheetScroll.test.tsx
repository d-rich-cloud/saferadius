import type { ReactNode } from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { MapBottomSheet, teamChatPanelHeight } from '@/features/map/MapBottomSheet';
import { useTeamStore } from '@/store/teamStore';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@/features/push/api', () => ({
  clearPushTokensForUser: jest.fn(async () => undefined),
}));

jest.mock('@/features/locationSharing/api', () => ({
  clearMyLocation: jest.fn(async () => undefined),
}));

jest.mock('@/features/chat/useTeamChat', () => ({
  useTeamChat: () => ({
    messages: [],
    loading: false,
    loadingOlder: false,
    send: jest.fn(),
    retry: jest.fn(),
    loadOlder: jest.fn(),
    unread: 0,
  }),
}));

jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: function MockBottomSheet({
      children,
      onChange,
    }: {
      children: React.ReactNode;
      onChange?: (index: number) => void;
    }) {
      const fired = React.useRef(false);
      React.useEffect(() => {
        if (!fired.current) {
          fired.current = true;
          onChange?.(1);
        }
      }, [onChange]);
      return <View>{children}</View>;
    },
    BottomSheetScrollView: ({ children }: { children: React.ReactNode }) => (
      <View testID="sheet-scroll">{children}</View>
    ),
    BottomSheetFlatList: ({
      ListHeaderComponent,
      ListFooterComponent,
    }: {
      ListHeaderComponent?: ReactNode;
      ListFooterComponent?: ReactNode;
    }) => (
      <View testID="sheet-messages">
        {ListHeaderComponent}
        {ListFooterComponent}
      </View>
    ),
  };
});

const sheetProps = {
  kindCounts: { official: 0, realtime_intel: 0, team: 0 },
  filteredIncidents: [],
  teamReports: [],
  emptyState: null,
  refreshing: false,
  onRefresh: () => undefined,
  onSelectThreat: () => undefined,
  services: [],
  attribution: '',
};

describe('team chat panel height', () => {
  it('keeps the composer above an open keyboard instead of the full sheet detent', () => {
    const closed = teamChatPanelHeight({
      windowHeight: 874,
      snapIndex: 1,
      bottomInset: 34,
      keyboardHeight: 0,
    });
    const open = teamChatPanelHeight({
      windowHeight: 874,
      snapIndex: 2,
      bottomInset: 34,
      keyboardHeight: 336,
    });
    expect(closed).toBe(Math.max(180, Math.round(874 * 0.48 - 160 - 34)));
    const extended = Math.max(180, Math.round(874 * 0.88 - 160 - 34));
    const sheetTop = 874 * (1 - 0.88);
    const chrome = 24 + 48 + 10;
    expect(open).toBe(Math.max(160, Math.round(874 - 336 - sheetTop - chrome)));
    expect(open).toBeLessThan(extended);
    expect(sheetTop + chrome + open).toBeLessThanOrEqual(874 - 336);
  });
});

describe('team chat sheet scrolling', () => {
  beforeEach(() => {
    useTeamStore.setState({
      activeTeamId: 'team-1',
      teams: [
        {
          id: 'team-1',
          name: 'Smoke',
          invite_code: 'SMOKE',
          created_at: '2026-01-01T00:00:00Z',
          asset_user_id: 'user-a',
        },
      ],
      members: [
        {
          team_id: 'team-1',
          user_id: 'user-a',
          role: 'owner',
          joined_at: '2026-01-01T00:00:00Z',
          profiles: { display_name: 'Ada' },
        },
      ],
      myRole: 'owner',
      removedNotice: null,
    });
  });

  it('does not put the message list inside the sheet scroll view', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<MapBottomSheet {...sheetProps} />);
    });

    const tabs = renderer!.root.findAll(
      (node) => typeof node.props.onPress === 'function' && node.props.accessibilityRole === 'tab',
    );
    await act(async () => {
      tabs[2]?.props.onPress();
    });

    const messages = renderer!.root.findAllByProps({ testID: 'sheet-messages' });
    const scrolls = renderer!.root.findAllByProps({ testID: 'sheet-scroll' });
    expect(messages.length).toBeGreaterThan(0);
    expect(scrolls).toHaveLength(0);

    const teamName = renderer!.root.findAll((node) => node.props.children === 'Smoke');
    expect(teamName.length).toBeGreaterThan(0);
    expect(messages[0]?.findAll((node) => node.props.children === 'Smoke').length ?? 0).toBe(0);
    expect(
      renderer!.root.findAll((node) => node.props.placeholder === 'Message team').length,
    ).toBeGreaterThan(0);
    expect(
      renderer!.root.findAll((node) => node.props.children === 'Asset').length,
    ).toBeGreaterThan(0);
    expect(renderer!.root.findAll((node) => node.props.children === 'Mark asset')).toHaveLength(0);
  });

  it('updates the asset label when the shared team value changes', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<MapBottomSheet {...sheetProps} />);
    });
    const tabs = renderer!.root.findAll(
      (node) => typeof node.props.onPress === 'function' && node.props.accessibilityRole === 'tab',
    );
    await act(async () => {
      tabs[2]?.props.onPress();
    });
    expect(
      renderer!.root.findAll((node) => node.props.children === 'Asset').length,
    ).toBeGreaterThan(0);

    await act(async () => {
      useTeamStore.getState().setTeams([
        {
          id: 'team-1',
          name: 'Smoke',
          invite_code: 'SMOKE',
          created_at: '2026-01-01T00:00:00Z',
          asset_user_id: null,
        },
      ]);
    });
    expect(renderer!.root.findAll((node) => node.props.children === 'Asset')).toHaveLength(0);
    expect(
      renderer!.root.findAll((node) => node.props.children === 'owner').length,
    ).toBeGreaterThan(0);
  });
});
