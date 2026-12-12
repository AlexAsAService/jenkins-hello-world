import express from 'express';

export const app = express();

app.get('/', (req, res) => {
  res.json({
    message: "Hello, World!",
    version: process.env.APP_VERSION || 'dev'
  });
})

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});
