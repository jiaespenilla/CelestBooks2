/**
 * Global Exception Filter
 * Standardizes error responses across the API
 */

import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const requestId = request.headers['x-request-id'] as string || 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let errors: any = null;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      message = typeof res === 'string' ? res : (res as any).message || exception.message;
      errors = typeof res === 'object' ? (res as any).errors : null;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      // Handle Prisma errors
      status = HttpStatus.BAD_REQUEST;
      message = this.handlePrismaError(exception);
    } else if (exception instanceof Error) {
      message = exception.message;
      this.logger.error(`Unhandled error [${requestId}]:`, exception.stack);
    }

    const errorResponse = {
      statusCode: status,
      message,
      errors,
      path: request.url,
      method: request.method,
      requestId,
      timestamp: new Date().toISOString(),
    };

    // Log errors (not client errors)
    if (status >= 500) {
      this.logger.error(`[${requestId}] ${request.method} ${request.url} - ${status} - ${message}`);
    } else if (status >= 400) {
      this.logger.warn(`[${requestId}] ${request.method} ${request.url} - ${status} - ${message}`);
    }

    response.status(status).json(errorResponse);
  }

  private handlePrismaError(error: Prisma.PrismaClientKnownRequestError): string {
    switch (error.code) {
      case 'P2002':
        const target = (error.meta?.target as string[])?.join(', ') || 'field';
        return `A record with this ${target} already exists`;
      case 'P2003':
        return 'Referenced record does not exist';
      case 'P2025':
        return 'Record not found';
      case 'P2014':
        return 'Invalid relation';
      default:
        return 'Database operation failed';
    }
  }
}