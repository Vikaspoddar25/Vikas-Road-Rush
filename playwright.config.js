export default {
  testDir: "e2e",
  timeout: 150000,
  workers: 1,
  webServer: { command: "npm start", url: "http://localhost:3000/api/health" },
  use: {
    baseURL: "http://localhost:3000",
    launchOptions: {
      args: [
        "--enable-unsafe-swiftshader",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
      ],
    },
  },
};
