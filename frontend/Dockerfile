FROM node:20-bullseye

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . /app

EXPOSE 3001

CMD ["npm", "run", "dev"]
