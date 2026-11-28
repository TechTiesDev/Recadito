/**
 * Registro desacoplado de módulos visuales del Frontend.
 * Cada proyecto registra sus vistas operativas (ej. Ventas, Tablero Kanban, Pedidos, Huerta)
 * y el Sidebar las filtra automáticamente según el rol activo o si SOPORTE ingresó a una empresa.
 */
const frontendModules = [];

export function registerFrontendModule({
  id,
  label,
  icon = '📦',
  roles = ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
  component,
}) {
  const existingIdx = frontendModules.findIndex((m) => m.id === id);
  const entry = { id, label, icon, roles, component };
  if (existingIdx >= 0) {
    frontendModules[existingIdx] = entry;
  } else {
    frontendModules.push(entry);
  }
}

export function getAvailableModulesForRole(rol) {
  return frontendModules.filter((m) => m.roles.includes(rol));
}
