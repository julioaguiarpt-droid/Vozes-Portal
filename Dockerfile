FROM node:24-slim
WORKDIR /app
COPY server.js demo.json ./
COPY public ./public
RUN mkdir /dados && chown node:node /dados
ENV DATA_DIR=/dados HOST=0.0.0.0 PORT=3000
USER node
VOLUME /dados
EXPOSE 3000
CMD ["node","server.js"]
