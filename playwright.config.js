export default {
  testDir: "e2e",
  timeout: 150000,
  workers: 1,
  webServer: {
    command:
      process.env.SITES_TEST === "worker"
        ? "node e2e/sites-server.js"
        : "npm start",
    url: "http://127.0.0.1:3000/",
  },
  use: {
    baseURL: "http://127.0.0.1:3000",
    launchOptions: {
      args: [
        "--enable-unsafe-swiftshader",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
      ],
    },
  },
};
