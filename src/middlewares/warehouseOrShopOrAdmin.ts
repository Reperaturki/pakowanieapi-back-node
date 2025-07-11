import { Request, Response, NextFunction } from 'express';

export default async function warehouseOrShop(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const { user } = req;
    if (
        !(
            // prettier-ignore
            // @ts-expect-error
            user?.permissionLevel.includes('warehouse') ||
            // @ts-expect-error
            user?.permissionLevel.includes('shop') ||
            // @ts-expect-error
            user?.permissionLevel.includes('admin')
        )
    ) {
        res.status(403).json({
            msg: 'Insufficent permission to access this resource!',
        });
        return;
    }

    next();
}
