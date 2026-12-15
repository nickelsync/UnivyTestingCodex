import { STATUS_CODES } from 'node:http';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { ApiErrorBody } from '@univy/shared';

export class ApiException extends HttpException {
  constructor(readonly body: ApiErrorBody, status: HttpStatus, readonly serverDiagnostic?: string) {
    super(body, status);
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const response = host.switchToHttp().getResponse();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    if (status >= 500) {
      const diagnostic = exception instanceof ApiException ? exception.serverDiagnostic : undefined;
      this.logger.error(diagnostic ? `HTTP request failed with status ${status}: ${diagnostic}` : `HTTP request failed with status ${status}`);
    }

    if (httpAdapter.isHeadersSent(response)) {
      httpAdapter.end(response);
      return;
    }

    const body: ApiErrorBody = exception instanceof ApiException && status < 500
      ? exception.body
      : { code: HttpStatus[status] ?? 'HTTP_ERROR', message: STATUS_CODES[status] ?? 'Request failed' };
    httpAdapter.reply(response, body, status);
  }
}
