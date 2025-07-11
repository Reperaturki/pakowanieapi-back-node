import { Router } from 'express';
import auth from '../middlewares/auth';
import UserController from '../controllers/user.controller';

const userRouter = Router();

userRouter.get('/me', auth, UserController.me);

export default userRouter;
