export function bindToolWindowDrag(windowElement, handle) {
  let drag;

  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('button') || innerWidth <= 760) return;
    const bounds = windowElement.getBoundingClientRect();
    drag = {
      pointerId: event.pointerId,
      offsetX: event.clientX - bounds.left,
      offsetY: event.clientY - bounds.top
    };
    handle.setPointerCapture(event.pointerId);
  });

  handle.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const maxX = Math.max(12, innerWidth - windowElement.offsetWidth - 12);
    const maxY = Math.max(12, innerHeight - windowElement.offsetHeight - 85);
    windowElement.style.left = Math.min(maxX, Math.max(12, event.clientX - drag.offsetX)) + 'px';
    windowElement.style.top = Math.min(maxY, Math.max(12, event.clientY - drag.offsetY)) + 'px';
  });

  const finish = () => {
    drag = null;
  };
  handle.addEventListener('pointerup', finish);
  handle.addEventListener('pointercancel', finish);
  const observer = new ResizeObserver(() => {
    if (windowElement.hidden || !windowElement.style.top) return;
    const maxY = Math.max(12, innerHeight - windowElement.offsetHeight - 85);
    if (parseFloat(windowElement.style.top) > maxY) windowElement.style.top = maxY + 'px';
  });
  observer.observe(windowElement);
  window.addEventListener('resize', () => {
    windowElement.style.removeProperty('top');
    windowElement.style.removeProperty('left');
  });
}
