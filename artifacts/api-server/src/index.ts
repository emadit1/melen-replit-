import app from "./app";
import { startReportScheduler } from "./services/report-scheduler";
import { startAutomationScheduler } from "./services/automation-scheduler";
import { startEmailPoller } from "./services/email-poller";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
  startReportScheduler();
  startAutomationScheduler();
  startEmailPoller();
});
