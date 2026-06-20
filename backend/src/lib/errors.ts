import { MESSAGES } from './messages';

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class AuthenticationError extends AppError {
  constructor(message = MESSAGES.errors.authenticationRequired) {
    super(message, 'AUTHENTICATION_REQUIRED', 401);
  }
}

export class AuthorizationError extends AppError {
  constructor(message = MESSAGES.errors.notAuthorized) {
    super(message, 'AUTHORIZATION_DENIED', 403);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 'VALIDATION_ERROR', 400, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = MESSAGES.errors.notFound) {
    super(message, 'NOT_FOUND', 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 'CONFLICT', 409);
  }
}

export class TierLimitError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 'TIER_LIMIT_REACHED', 402, details);
  }
}

export class RateLimitError extends AppError {
  constructor(message = MESSAGES.errors.tooManyRequests) {
    super(message, 'RATE_LIMITED', 429);
  }
}

export class ExternalServiceError extends AppError {
  constructor(service: string, _cause?: unknown) {
    super(MESSAGES.errors.externalServiceError(service), 'EXTERNAL_SERVICE_ERROR', 502, { service });
  }
}
