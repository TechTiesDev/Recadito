const { UnauthorizedError, ForbiddenError, NotFoundError } = require('./errors');
const { verifyToken } = require('./crypto');

/**
 * Permisos base del Core Blueprint.
 * Cada módulo de proyecto (ej. ventas, taller, pedidos) puede registrar sus propios permisos
 * dinámicamente mediante `registry.registerModule({ permissions: { ... } })`.
 */
const BASE_PERMISSIONS = {
  SOPORTE_PLATAFORMA: ['SOPORTE'],
  GESTIONAR_USUARIOS_EMPRESA: ['DUENO', 'SOPORTE'],
  VER_AUDITORIA_EMPRESA: ['DUENO', 'SOPORTE'],
  GESTIONAR_BACKUPS_STORAGE: ['DUENO', 'SOPORTE'],
  OPERAR_MODULO_ESTANDAR: ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
};

class ModuleRegistry {
  constructor() {
    this.modules = new Map();
    this.routes = [];
    this.permissions = { ...BASE_PERMISSIONS };
  }

  registerPermissions(permMap = {}) {
    for (const [key, roles] of Object.entries(permMap)) {
      this.permissions[key] = Array.from(new Set(roles));
    }
  }

  hasPermission(rol, permissionKey) {
    const allowed = this.permissions[permissionKey];
    if (!allowed) return false;
    return allowed.includes(rol);
  }

  /**
   * Registra un módulo desacoplado en el backend.
   * @param {object} definition
   * @param {string} definition.name Nombre único del módulo (ej. 'tenancy', 'auth', 'ventas')
   * @param {string} [definition.prefix] Prefijo de ruta (ej. '/api/v1/ventas')
   * @param {object} [definition.permissions] Mapa de permisos RBAC que agrega el módulo
   * @param {function} [definition.init] Hook de inicialización (ej. DDL de tablas propias del módulo)
   * @param {Array} [definition.routes] Arreglo de rutas `{ method, path, permission, allowWithoutCompany, handler }`
   */
  registerModule(definition) {
    if (!definition || !definition.name) {
      throw new Error('Todo módulo debe declarar un nombre único (`name`).');
    }

    if (definition.permissions) {
      this.registerPermissions(definition.permissions);
    }

    const prefix = (definition.prefix || '').replace(/\/$/, '');
    const moduleRoutes = (definition.routes || []).map((route) => {
      const fullPath = `${prefix}${route.path || ''}` || '/';
      return {
        ...route,
        moduleName: definition.name,
        method: (route.method || 'GET').toUpperCase(),
        fullPath,
        matcher: compilePathMatcher(fullPath),
      };
    });

    this.modules.set(definition.name, {
      ...definition,
      routes: moduleRoutes,
    });

    this.routes.push(...moduleRoutes);
    return this;
  }

  async initializeAll(db) {
    for (const mod of this.modules.values()) {
      if (typeof mod.init === 'function') {
        await mod.init(db);
      }
    }
  }

  matchRoute(method, pathname) {
    const upperMethod = method.toUpperCase();
    for (const route of this.routes) {
      if (route.method !== upperMethod) continue;
      const params = route.matcher(pathname);
      if (params !== null) {
        return { route, params };
      }
    }
    return null;
  }

  async resolveActor(req, db, { allowWithoutCompany = false, permission = null } = {}) {
    const authHeader = req.headers['authorization'] || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('No autenticado. Token Bearer requerido.');
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token);
    if (!payload) {
      throw new UnauthorizedError('Token inválido o expirado.');
    }

    const userId = payload.sub || payload.id;
    const user = await db.get('SELECT * FROM usuarios WHERE id = ?', [userId]);
    if (!user || !user.activo) {
      throw new UnauthorizedError('Usuario inexistente o deshabilitado.');
    }

    if (user.rol !== 'SOPORTE') {
      if (!user.empresa_id) {
        throw new ForbiddenError('El usuario no tiene una empresa asignada.');
      }
      const empresa = await db.get('SELECT * FROM empresas WHERE id = ?', [user.empresa_id]);
      if (!empresa || !empresa.activo) {
        throw new ForbiddenError('La empresa asociada se encuentra inactiva.');
      }
      user.empresa = empresa;
      user.empresa_nombre = empresa.nombre;
    } else {
      // Rol SOPORTE: puede operar globalmente (empresa_id = null) o inmerso en una empresa
      if (payload.empresa_id) {
        const empresa = await db.get('SELECT * FROM empresas WHERE id = ?', [payload.empresa_id]);
        if (!empresa) {
          throw new NotFoundError('La empresa del contexto de soporte no existe.');
        }
        user.empresa_id = empresa.id;
        user.empresa = empresa;
        user.empresa_nombre = empresa.nombre;
      } else {
        user.empresa_id = null;
        user.empresa = null;
        user.empresa_nombre = null;
      }
    }

    if (!allowWithoutCompany && !user.empresa_id) {
      throw new ForbiddenError('Debe seleccionar/ingresar a una empresa para operar en este módulo.');
    }

    if (permission && !this.hasPermission(user.rol, permission)) {
      throw new ForbiddenError(
        `ACCESO_DENEGADO_RBAC: El rol '${user.rol}' no posee el permiso '${permission}'.`
      );
    }

    return user;
  }
}

function compilePathMatcher(pattern) {
  const cleanPattern = pattern.replace(/\/+$/, '') || '/';
  const keys = [];
  const regexStr = cleanPattern
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) {
        keys.push(segment.slice(1));
        return '([^/]+)';
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');

  const regex = new RegExp(`^${regexStr || '/'}$`);
  return (pathname) => {
    const cleanPath = pathname.replace(/\/+$/, '') || '/';
    const match = regex.exec(cleanPath);
    if (!match) return null;
    const params = {};
    keys.forEach((k, idx) => {
      params[k] = decodeURIComponent(match[idx + 1]);
    });
    return params;
  };
}

module.exports = { ModuleRegistry, BASE_PERMISSIONS };
