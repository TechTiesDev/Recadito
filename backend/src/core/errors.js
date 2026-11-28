class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details = null } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, { statusCode: 400, code: 'VALIDATION_ERROR', details });
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'No autenticado. Inicie sesión.') {
    super(message, { statusCode: 401, code: 'UNAUTHORIZED' });
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'No posee permisos para ejecutar esta acción.') {
    super(message, { statusCode: 403, code: 'FORBIDDEN' });
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Recurso no encontrado.') {
    super(message, { statusCode: 404, code: 'NOT_FOUND' });
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflicto de estado o registro duplicado.') {
    super(message, { statusCode: 409, code: 'CONFLICT' });
  }
}

function serializeError(err, requestId = null) {
  const isImmutableViolation =
    err && typeof err.message === 'string' && err.message.includes('VIOLACION_SEGURIDAD_RNF04');

  const statusCode = isImmutableViolation ? 403 : err.statusCode || 500;
  const code = isImmutableViolation
    ? 'AUDIT_IMMUTABILITY_VIOLATION'
    : err.code || (statusCode === 400 ? 'BAD_REQUEST' : 'INTERNAL_ERROR');

  return {
    statusCode,
    body: {
      ok: false,
      error: {
        code,
        message: err.message || 'Error interno del servidor',
        details: err.details || null,
        request_id: requestId,
      },
    },
  };
}

module.exports = {
  AppError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  serializeError,
};
