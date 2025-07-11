import { Request, Response, NextFunction } from 'express';

export default async function shop(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const { user } = req;
    if (
        // @ts-expect-error
        !user?.permissionLevel.includes('shop') ||
        // @ts-expect-error
        !user?.permissionLevel.includes('admin')
    ) {
        res.status(403).json({
            msg: 'Insufficient permission to access this resource!',
        });
        return;
    }

    next();
}
