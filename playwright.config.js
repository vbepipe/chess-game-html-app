const { defineConfig } = require('@playwright/test');

/* The tests open index.html as a file, the way most people do. Run "npm run build" first. */
module.exports = defineConfig({
  testDir: 'tests/browser',
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { viewport: { width: 1280, height: 820 }, trace: 'retain-on-failure' },
  projects: ['chromium', 'firefox', 'webkit'].map(name => ({ name, use: { browserName: name } }))
});
