import { randomBytes } from 'node:crypto';

const generateSecretKey = () => {
    const secretKey = randomBytes(512).toString('base64');

    return secretKey;
};

const secretKey = generateSecretKey();
console.log(secretKey);
