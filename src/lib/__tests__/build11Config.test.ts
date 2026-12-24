import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../..');

describe('Build 11 EAS and Maps config', () => {
  const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8')) as {
    build: Record<string, { channel?: string; environment?: string }>;
    submit: Record<string, { ios?: { ascAppId?: string }; extends?: string }>;
  };
  const appConfig = readFileSync(join(root, 'app.config.ts'), 'utf8');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>;
  };

  it('sets the App Store Connect app id on every iOS submit profile', () => {
    expect(eas.submit.testflight?.ios?.ascAppId).toBe('6850225086');
    expect(eas.submit.preview?.ios?.ascAppId).toBe('6850225086');
    expect(JSON.stringify(eas)).not.toContain('[CLIENT_ASC_APP_ID]');
    expect(JSON.stringify(eas)).not.toContain('ascApiKey');
    expect(JSON.stringify(eas)).not.toContain('.p8');
  });

  it('pins preview builds to the EAS preview environment', () => {
    expect(eas.build.preview?.environment).toBe('preview');
    expect(eas.build['android-preview']?.environment).toBe('preview');
    expect(eas.build.testflight?.environment).toBe('preview');
    expect(eas.build.production?.environment).toBe('production');
  });

  it('does not set unused Expo Update channels', () => {
    expect(pkg.dependencies['expo-updates']).toBeUndefined();
    for (const profile of Object.values(eas.build)) {
      expect(profile.channel).toBeUndefined();
    }
  });

  it('wires the public Maps key into Android config and the maps plugin', () => {
    expect(appConfig).toContain('EXPO_PUBLIC_GOOGLE_MAPS_API_KEY');
    expect(appConfig).toContain('androidGoogleMapsApiKey');
    expect(appConfig).toContain('googleMaps');
    expect(appConfig).toContain('apiKey: GOOGLE_MAPS_API_KEY');
  });
});
