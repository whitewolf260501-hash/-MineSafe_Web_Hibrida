export interface PanelPosition { x: number; y: number }

/** Mantiene el aviso completo dentro de la ventana, incluso cuando cambia su tamaño. */
export function clampPanelPosition(position: PanelPosition, panelWidth: number, panelHeight: number, viewportWidth: number, viewportHeight: number, margin = 8): PanelPosition {
  const xMax = Math.max(margin, viewportWidth - panelWidth - margin);
  const yMax = Math.max(margin, viewportHeight - panelHeight - margin);
  return {
    x: Math.min(xMax, Math.max(margin, position.x)),
    y: Math.min(yMax, Math.max(margin, position.y)),
  };
}
