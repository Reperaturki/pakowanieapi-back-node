import { Request, Response, NextFunction } from 'express';

export default async function admin(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const { user } = req;
    // @ts-expect-error
    if (!user?.permissionLevel.includes('admin')) {
        res.status(403).json({
            msg: 'Insufficent permission to access this resource!',
        });
        return;
    }

    next();
}
