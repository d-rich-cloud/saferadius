import { ScrollView, StyleSheet, Text } from 'react-native';

import { PRIVACY_POLICY_MARKDOWN } from '@/content/legalText';
import { useThemeColors } from '@/theme/useThemeColors';

export default function PrivacyPolicyScreen() {
  const colors = useThemeColors();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
    >
      <Text style={[styles.body, { color: colors.text }]}>{PRIVACY_POLICY_MARKDOWN}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 15, lineHeight: 22, fontFamily: 'System' },
});
