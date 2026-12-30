const { exports: entries } = require('../package.json');

describe('package exports', () => {
  const conditional = Object.entries(entries).filter(
    ([, entry]) => typeof entry === 'object',
  );

  // Expo's tsconfig enables the react-native condition: if it wins over
  // `types`, apps type-check our raw source.
  it.each(conditional)('%s lists types first', (_name, entry) => {
    expect(Object.keys(entry)[0]).toBe('types');
  });

  it.each(conditional.filter(([name]) => name !== './metro'))(
    '%s resolves to source in Metro',
    (_name, entry) => {
      expect(Object.keys(entry)[1]).toBe('react-native');
    },
  );
});
