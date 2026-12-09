// Preserva o ponto sob o cursor ao alterar a escala do mapa.
export function reposicionarZoom(
  viewport: HTMLElement, seletorGrade: string,
  x: number, y: number, atualizar: () => void
): void {
  const grade = viewport.querySelector<HTMLElement>(seletorGrade);
  if (!grade) return;
  const antes = grade.getBoundingClientRect();
  const fx = antes.width ? (x - antes.left) / antes.width : 0;
  const fy = antes.height ? (y - antes.top) / antes.height : 0;
  atualizar();
  const depois = grade.getBoundingClientRect();
  viewport.scrollLeft += depois.left + fx * depois.width - x;
  viewport.scrollTop += depois.top + fy * depois.height - y;
}
