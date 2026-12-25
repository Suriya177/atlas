FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY *.mjs ./
RUN mkdir /tokens && chown node:node /tokens
USER node
CMD ["node", "issuer.mjs"]
