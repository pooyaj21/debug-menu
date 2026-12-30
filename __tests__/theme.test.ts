import { onColor, resolveTheme } from '../src/theme/theme';

describe('resolveTheme', () => {
  it('themes buttons from primary alone, with a readable label', () => {
    const yellow = resolveTheme('light', { colors: { primary: '#ffe066' } });
    expect(yellow.colors).toMatchObject({
      action: '#ffe066',
      onAction: '#000000',
    });
    const navy = resolveTheme('dark', { colors: { primary: '#0b1f4b' } });
    expect(navy.colors).toMatchObject({
      action: '#0b1f4b',
      onAction: '#ffffff',
    });
  });

  it('keeps explicit action colors', () => {
    const { colors } = resolveTheme('light', {
      colors: { primary: '#ffe066', action: '#123456', onAction: '#abcdef' },
    });
    expect(colors).toMatchObject({ action: '#123456', onAction: '#abcdef' });
  });

  it('defaults the radius and accepts 0', () => {
    expect(resolveTheme('light').radius).toBe(12);
    expect(resolveTheme('light', { radius: 0 }).radius).toBe(0);
  });
});

it('onColor reads any color format', () => {
  expect(onColor('white')).toBe('#000000');
  expect(onColor('rgb(0, 0, 0)')).toBe('#ffffff');
});
