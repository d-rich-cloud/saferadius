import TestRenderer, { act } from 'react-test-renderer';
import { Keyboard, StyleSheet } from 'react-native';

import DeleteAccountScreen from '../../../../app/(tabs)/settings/delete-account';
import { SIGNED_OUT_DELETE_MESSAGE } from '@/features/privacy/deleteAccount';

const mockSignIn = jest.fn();
const mockSignOut = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockResolveEmail = jest.fn();
const mockDelete = jest.fn();
const mockHygiene = jest.fn();

jest.mock('@/features/auth/authStore', () => ({
  useAuthStore: (
    selector: (state: { signIn: typeof mockSignIn; signOut: typeof mockSignOut }) => unknown,
  ) => selector({ signIn: mockSignIn, signOut: mockSignOut }),
}));

jest.mock('@/features/auth/signOutHygiene', () => ({
  performSignOutHygiene: (...args: unknown[]) => mockHygiene(...args),
}));

jest.mock('@/features/privacy/deleteAccount', () => {
  const actual = jest.requireActual('@/features/privacy/deleteAccount');
  return {
    ...actual,
    resolveDeleteAccountEmail: () => mockResolveEmail(),
    deleteAccountRemote: (...args: unknown[]) => mockDelete(...args),
  };
});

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

describe('delete account confirmation', () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    mockSignOut.mockReset();
    mockBack.mockReset();
    mockReplace.mockReset();
    mockResolveEmail.mockReset();
    mockDelete.mockReset();
    mockHygiene.mockReset();
    mockSignIn.mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue(undefined);
    mockHygiene.mockResolvedValue(undefined);
    mockResolveEmail.mockResolvedValue('owner@test.local');
    mockDelete.mockResolvedValue({ ok: true });
  });

  it('keeps the confirmation phrase free of correction and capitalization', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<DeleteAccountScreen />);
    });
    const confirm = renderer!.root.findByProps({ accessibilityLabel: 'Type DELETE to confirm' });
    expect(confirm.props.autoCorrect).toBe(false);
    expect(confirm.props.spellCheck).toBe(false);
    expect(confirm.props.autoCapitalize).toBe('none');
    expect(confirm.props.autoComplete).toBe('off');
    expect(confirm.props.textContentType).toBe('none');
  });

  it('keeps the confirm and cancel controls above the open keyboard', async () => {
    const handlers = new Map<string, (event?: { endCoordinates?: { height?: number } }) => void>();
    const addListener = jest.spyOn(Keyboard, 'addListener').mockImplementation((type, handler) => {
      handlers.set(type, handler as (event?: { endCoordinates?: { height?: number } }) => void);
      return { remove: jest.fn() } as ReturnType<typeof Keyboard.addListener>;
    });
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<DeleteAccountScreen />);
    });
    await act(async () => {
      handlers.get('keyboardWillShow')?.({ endCoordinates: { height: 336 } });
    });
    const button = renderer!.root.findByProps({ accessibilityLabel: 'Delete my account' });
    let paddingBottom = 0;
    let node = button.parent;
    while (node) {
      paddingBottom = Math.max(
        paddingBottom,
        StyleSheet.flatten(node.props?.style)?.paddingBottom ?? 0,
      );
      node = node.parent;
    }
    expect(paddingBottom).toBeGreaterThanOrEqual(336);
    await act(async () => {
      handlers.get('keyboardWillHide')?.();
    });
    paddingBottom = 0;
    node = button.parent;
    while (node) {
      paddingBottom = Math.max(
        paddingBottom,
        StyleSheet.flatten(node.props?.style)?.paddingBottom ?? 0,
      );
      node = node.parent;
    }
    expect(paddingBottom).toBeLessThan(336);
    addListener.mockRestore();
  });

  it('cancels without deleting', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<DeleteAccountScreen />);
    });
    await act(async () => {
      press(renderer!, 'Cancel account deletion');
    });
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('rejects a corrected confirmation without calling deletion', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<DeleteAccountScreen />);
    });
    const confirm = renderer!.root.findByProps({ accessibilityLabel: 'Type DELETE to confirm' });
    await act(async () => {
      confirm.props.onChangeText('DELETED');
    });
    await act(async () => {
      press(renderer!, 'Delete my account');
    });
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(renderer!.root.findByProps({ children: 'Type DELETE to confirm.' })).toBeTruthy();
  });

  it('reports a missing session instead of using a remembered user', async () => {
    mockResolveEmail.mockResolvedValue(null);
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<DeleteAccountScreen />);
    });
    const confirm = renderer!.root.findByProps({ accessibilityLabel: 'Type DELETE to confirm' });
    await act(async () => {
      confirm.props.onChangeText('DELETE');
    });
    await act(async () => {
      press(renderer!, 'Delete my account');
    });
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
    expect(renderer!.root.findByProps({ children: SIGNED_OUT_DELETE_MESSAGE })).toBeTruthy();
  });

  it('reauthenticates from the fresh session and shows success', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<DeleteAccountScreen />);
    });
    const password = renderer!.root.findByProps({ accessibilityLabel: 'Password' });
    const confirm = renderer!.root.findByProps({ accessibilityLabel: 'Type DELETE to confirm' });
    await act(async () => {
      password.props.onChangeText('TestPass123!');
      confirm.props.onChangeText('DELETE');
    });
    await act(async () => {
      press(renderer!, 'Delete my account');
    });
    expect(mockSignIn).toHaveBeenCalledWith('owner@test.local', 'TestPass123!');
    expect(mockDelete).toHaveBeenCalledWith('DELETE');
    expect(mockHygiene).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(renderer!.root.findByProps({ children: 'Account deleted.' })).toBeTruthy();

    await act(async () => {
      press(renderer!, 'Continue after account deletion');
    });
    expect(mockReplace).toHaveBeenCalledWith('/settings/sign-in');
  });
});
