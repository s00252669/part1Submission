import express, { Request, Response, NextFunction } from 'express';
import cookieParser  from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { logger } from './middleware/logger.middleware';
import {swaggerSpec} from './config/swagger';
import componentRoutes from './routes/component.routes';
import  authRoutes  from './routes/auth.routes';
import buildRoutes from './routes/build.routes';
import cors from 'cors';
import { env } from './config/env';
import { AppError } from './utils/apperrors';

export const app = express();
app.use(cors({
  origin: env.corsOrigin,
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());  
app.use(logger);

app.get('/ping', (req: Request, res: Response) => {
  res.status(200).json({ message: 'hello from Ben' });
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/openapi.json', (req: Request, res: Response) => {
  res.json(swaggerSpec);
});
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/components', componentRoutes); 
app.use('/api/v1/builds', buildRoutes);

// Unknown route
app.use((req: Request, res: Response) => {
  res.status(404).json({ message: `Route ${req.originalUrl} not found` });
});

// Error handler: catches malformed JSON in request bodies
app.use((err: Error & { type?: string }, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ message: err.message });
    return; 

  }
  if (err.type === 'entity.parse.failed') {
    res.status(400).json({ message: 'Malformed JSON in request body' });
    return; 
  }
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
});