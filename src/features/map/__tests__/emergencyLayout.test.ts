import { emergencyAndTeamLayout, rectsIntersect } from '@/features/map/emergencyLayout';

const PROFILES = [
  {
    name: 'iPhone 18 Pro',
    containerWidth: 402,
    containerHeight: 874,
    topInset: 59,
    bottomInset: 34,
    minTap: 44,
  },
  {
    name: 'iPhone SE',
    containerWidth: 375,
    containerHeight: 667,
    topInset: 20,
    bottomInset: 0,
    minTap: 44,
  },
  {
    name: 'Pixel 6a',
    containerWidth: 411,
    containerHeight: 914,
    topInset: 24,
    bottomInset: 48,
    minTap: 48,
  },
  {
    name: 'small Android',
    containerWidth: 360,
    containerHeight: 640,
    topInset: 24,
    bottomInset: 48,
    minTap: 48,
  },
];

describe('emergency and team button layout', () => {
  it.each(PROFILES)(
    'keeps 911 off the Team tab on $name at every sheet stop',
    ({ containerWidth, containerHeight, topInset, bottomInset, minTap }) => {
      for (const sheetIndex of [0, 1, 2]) {
        for (const keyboardHeight of [0, 280]) {
          for (const fontScale of [1, 1.6]) {
            const { emergency, team } = emergencyAndTeamLayout({
              containerWidth,
              containerHeight,
              sheetIndex,
              topInset,
              bottomInset,
              keyboardHeight,
              fontScale,
              minTap,
            });
            expect(rectsIntersect(emergency, team)).toBe(false);
            expect(emergency.width).toBeGreaterThanOrEqual(64);
            expect(emergency.height).toBeGreaterThanOrEqual(64);
            expect(team.width).toBeGreaterThanOrEqual(minTap);
            expect(team.height).toBeGreaterThanOrEqual(minTap);
            expect(emergency.x).toBeGreaterThanOrEqual(0);
            expect(emergency.y).toBeGreaterThanOrEqual(topInset);
            expect(emergency.x + emergency.width).toBeLessThanOrEqual(containerWidth);
            expect(emergency.y + emergency.height).toBeLessThanOrEqual(
              containerHeight - keyboardHeight + 0.5,
            );
          }
        }
      }
    },
  );
});
