import { NextFunction, Request, Response, Router } from 'express';
import authRouter from './auth';
import packingRouter from './packing';
import userRouter from './user';
import logsRouter from './logs';
import docsRouter from './docs';

const router = Router();

router.use('/auth', authRouter);
router.use('/packing', packingRouter);
router.use('/users', userRouter);
router.use('/logs', logsRouter);
router.use('/docs', docsRouter);
router.get('/', (req: Request, res: Response, next: NextFunction) => {
    res.status(200).json({ msg: 'Up and running' });
});

export default router;
