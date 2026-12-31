export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent || '');
}

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"], [role="combobox"], [role="searchbox"], .ant-select-open, .ant-picker-dropdown';

export function isElementEditable(el: EventTarget | null | undefined): boolean {
  if (!el || typeof el !== 'object') return false;
  const node = el as HTMLElement;
  if (node.isContentEditable) return true;
  const tag = typeof node.tagName === 'string' ? node.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (typeof node.closest === 'function' && node.closest(EDITABLE_SELECTOR)) return true;
  return false;
}

export function isEditableTarget(
  eventTarget: EventTarget | null | undefined,
  activeElement?: Element | null
): boolean {
  if (isElementEditable(eventTarget)) return true;
  if (activeElement && isElementEditable(activeElement)) return true;
  if (typeof document !== 'undefined') {
    if (
      document.querySelector(
        '.ant-select-open, .ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden)'
      )
    ) {
      return true;
    }
  }
  return false;
}

export function hasOpenBlockingOverlay(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector(
      '[role="dialog"], [role="alertdialog"], [data-radix-popper-content-wrapper], [data-work-popover="true"], .ant-modal-wrap:not([style*="display: none"]), .ant-drawer-open, .ant-dropdown:not(.ant-dropdown-hidden)'
    )
  );
}
