/**
 * @file Configura Chrome sin interfaz gráfica en tamaño de escritorio para probar el foco del
 * panel lateral.
 */
module.exports = (config) => {
  config.set({
    frameworks: ['jasmine'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
      require('karma-coverage'),
    ],
    reporters: ['progress', 'kjhtml'],
    jasmineHtmlReporter: { suppressAll: true },
    coverageReporter: {
      dir: 'coverage/conecta-portal-datos-shell',
      subdir: '.',
      reporters: [{ type: 'html' }, { type: 'text-summary' }],
    },
    customLaunchers: {
      ChromeHeadlessDesktop: {
        base: 'ChromeHeadless',
        flags: ['--window-size=1280,900'],
      },
    },
  });
};
