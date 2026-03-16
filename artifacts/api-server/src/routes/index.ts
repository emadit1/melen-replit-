import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import ticketsRouter from "./tickets";
import notesRouter from "./notes-route";
import departmentsRouter from "./departments-route";
import usersRouter from "./users-route";
import notificationsRouter from "./notifications-route";
import waMessagesRouter from "./wa-messages-route";
import settingsRouter from "./settings-route";
import attachmentsRouter from "./attachments-route";
import auditLogsRouter from "./audit-logs-route";
import dashboardRouter from "./dashboard-route";
import sallaRouter from "./salla-route";
import cannedResponsesRouter from "./canned-responses-route";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(ticketsRouter);
router.use(notesRouter);
router.use(departmentsRouter);
router.use(usersRouter);
router.use(notificationsRouter);
router.use(waMessagesRouter);
router.use(settingsRouter);
router.use(attachmentsRouter);
router.use(auditLogsRouter);
router.use(dashboardRouter);
router.use(sallaRouter);
router.use(cannedResponsesRouter);

export default router;
