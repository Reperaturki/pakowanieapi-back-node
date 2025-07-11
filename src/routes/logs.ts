import { Router } from 'express';
import LogsController from '../controllers/logs.controller';
import auth from '../middlewares/auth';
import admin from '../middlewares/admin';

const logsRouter = Router();

logsRouter.get('/', auth, admin, LogsController.getLogs);
logsRouter.get('/:filename', auth, admin, LogsController.getLogsFromFile);

export default logsRouter;
