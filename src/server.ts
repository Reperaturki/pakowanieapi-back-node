import appConf from './app';
import logger from './utils/logger';

logger.info('Socket listening');

appConf.server
    .listen(appConf.PORT, () => {
        logger.info(`Server up and running on port: ${appConf.PORT}`);
    })
    .on('error', (error) => {
        logger.error(error);
    });
