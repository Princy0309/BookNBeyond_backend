import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { isDevelopment } from './config/env.js';
import {pinoHttp} from 'pino-http';
import { logger } from './config/logger.js';
import { requestIdMiddleware } from './shared/middleware/request-id.middleware.js';
import { router } from './routes/index.js';
import { errorMiddleware } from './shared/middleware/error.middleware.js';

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: isDevelopment }));
app.use(requestIdMiddleware);
app.use(express.json({ limit: '16kb' }));
app.use(pinoHttp({ logger }));
app.use(router);

app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Route not found', requestId: req.requestId }
    })
})
app.use(errorMiddleware);

export { app };