import AuthController from '../controllers/auth.controller';
import { Router } from 'express';
import auth from '../middlewares/auth';
import sudo from '../middlewares/sudo';
import passport from 'passport';

const authRouter = Router();

authRouter.post('/sign-up', AuthController.create);
authRouter.post('/login', passport.authenticate('local'), AuthController.login);
authRouter.post('/logout', AuthController.logOut);
authRouter.post('/activate-sudo-mode', auth, AuthController.activateSudoMode);
authRouter.post('/change-password', auth, sudo, AuthController.changePassword);

export default authRouter;
