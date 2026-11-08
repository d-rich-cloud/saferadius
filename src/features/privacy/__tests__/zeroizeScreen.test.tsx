import TestRenderer, { act } from 'react-test-renderer';

import ZeroizeScreen from '../../../../app/(tabs)/settings/zeroize';

const mockZeroize = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('@/features/privacy/zeroizeAppData', () => ({
  ZEROIZE_PHRASE: 'ZEROIZE',
  zeroizeAppData: (...args: unknown[]) => mockZeroize(...args),
  describeZeroizeResult: () => 'SafeRadius data on this phone was cleared and you were signed out.',
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace }),
}));

jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ clear: jest.fn() }),
}));

function press(renderer: TestRenderer.ReactTestRenderer, label: string) {
  const button = renderer.root.find(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  );
  button.props.onPress();
}

describe('clear app data confirmation', () => {
  beforeEach(() => {
    mockZeroize.mockReset();
    mockBack.mockReset();
    mockReplace.mockReset();
    mockZeroize.mockResolvedValue({
      localCleared: true,
      location: 'cleared',
      pushTokens: 'cleared',
      session: 'revoked',
    });
  });

  it('does not clear on cancel or before the typed confirmation', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<ZeroizeScreen />);
    });

    await act(async () => {
      press(renderer!, 'Cancel clearing app data');
    });
    expect(mockBack).toHaveBeenCalled();
    expect(mockZeroize).not.toHaveBeenCalled();

    const confirm = renderer!.root.findByProps({
      accessibilityLabel: 'Type ZEROIZE to confirm',
    });
    await act(async () => {
      confirm.props.onChangeText('ZERO');
      press(renderer!, 'Clear app data on this phone');
    });
    expect(mockZeroize).not.toHaveBeenCalled();
  });

  it('clears only after ZEROIZE is typed and the button is pressed', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<ZeroizeScreen />);
    });
    const confirm = renderer!.root.findByProps({
      accessibilityLabel: 'Type ZEROIZE to confirm',
    });
    await act(async () => {
      confirm.props.onChangeText('ZEROIZE');
    });
    await act(async () => {
      press(renderer!, 'Clear app data on this phone');
    });
    expect(mockZeroize).toHaveBeenCalledTimes(1);
    expect(
      renderer!.root.findAll(
        (node) =>
          typeof node.props.children === 'string' && node.props.children.includes('signed out'),
      ).length,
    ).toBeGreaterThan(0);
  });
});
