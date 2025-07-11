FROM node:20

RUN npm install pm2 -g

WORKDIR /usr/src/app

COPY package*.json ./
COPY . .

RUN npm install

EXPOSE 4000

CMD ["pm2-runtime", "start", "npm", "--", "start"]
