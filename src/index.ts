import express from 'express';

const app = express();

app.get('/', (req, res) => {
  res.json({
    message: "Hello, World!",
    version: process.env.APP_VERSION || 'dev'
  });
})

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(3000, () => {
  console.log('Listening on port 3000');
})