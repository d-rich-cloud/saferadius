export const EMERGENCY_BUTTON_SIZE = 64;
export const EMERGENCY_BUTTON_GAP = 12;
export const EMERGENCY_BUTTON_EDGE = 16;
/** gorhom handle: padding 10 + indicator 4 + padding 10. */
export const SHEET_HANDLE_HEIGHT = 24;
export const SHEET_TAB_GAP = 8;
export const SHEET_TAB_PADDING = 16;

export type LayoutBox = { x: number; y: number; width: number; height: number };

export function sheetCoverHeight(
  index: number,
  containerHeight: number,
  bottomInset: number,
): number {
  if (index <= 0) return 88 + bottomInset;
  if (index === 1) return containerHeight * 0.48;
  return containerHeight * 0.88;
}

export function rectsIntersect(a: LayoutBox, b: LayoutBox): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/**
 * The 911 button sits on the trailing edge of the sheet's tab row.
 * The Team tab is the third equal tab in the space to the left of that button.
 */
export function emergencyAndTeamLayout(input: {
  containerWidth: number;
  containerHeight: number;
  sheetIndex: number;
  topInset: number;
  bottomInset: number;
  keyboardHeight?: number;
  fontScale?: number;
  minTap: number;
}): { emergency: LayoutBox; team: LayoutBox; tabRowPaddingRight: number } {
  const fontScale = input.fontScale ?? 1;
  const keyboardHeight = Math.max(0, input.keyboardHeight ?? 0);
  const buttonSize = Math.max(EMERGENCY_BUTTON_SIZE, Math.round(EMERGENCY_BUTTON_SIZE * fontScale));
  const tabHeight = Math.max(input.minTap, Math.round(input.minTap * fontScale));
  const usableBottom = Math.max(0, input.containerHeight - keyboardHeight);
  const sheetHeight = Math.min(
    sheetCoverHeight(input.sheetIndex, input.containerHeight, input.bottomInset),
    Math.max(0, usableBottom - input.topInset),
  );
  const sheetTop = usableBottom - sheetHeight;
  const tabTop = sheetTop + SHEET_HANDLE_HEIGHT;

  let buttonY = tabTop + (tabHeight - buttonSize) / 2;
  const minY = input.topInset + 8;
  const maxY = Math.max(minY, usableBottom - buttonSize - 8);
  buttonY = Math.min(Math.max(buttonY, minY), maxY);

  const emergency: LayoutBox = {
    x: input.containerWidth - EMERGENCY_BUTTON_EDGE - buttonSize,
    y: buttonY,
    width: buttonSize,
    height: buttonSize,
  };

  const rowRight = emergency.x - EMERGENCY_BUTTON_GAP;
  const rowLeft = SHEET_TAB_PADDING;
  const inner = Math.max(0, rowRight - rowLeft);
  const tabWidth = (inner - SHEET_TAB_GAP * 2) / 3;
  const team: LayoutBox = {
    x: rowLeft + 2 * (tabWidth + SHEET_TAB_GAP),
    y: tabTop,
    width: tabWidth,
    height: tabHeight,
  };

  return {
    emergency,
    team,
    tabRowPaddingRight: input.containerWidth - rowRight,
  };
}
