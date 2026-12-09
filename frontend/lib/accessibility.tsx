/**
 * Accessibility utilities for ARIA labels, keyboard navigation, and screen reader support
 */

import React from 'react';

/**
 * Generate consistent ARIA labels for common UI elements
 */
export const ariaLabels = {
  button: {
    close: 'Close dialog',
    submit: 'Submit form',
    cancel: 'Cancel action',
    delete: 'Delete item',
    edit: 'Edit item',
    save: 'Save changes',
    back: 'Go back',
    next: 'Next page',
    previous: 'Previous page',
    expand: 'Expand menu',
    collapse: 'Collapse menu',
    menu: 'Open menu'
  },

  input: {
    search: 'Search',
    email: 'Email address',
    password: 'Password',
    name: 'Full name',
    phone: 'Phone number',
    address: 'Street address',
    city: 'City',
    state: 'State or province',
    zip: 'Postal code'
  },

  dialog: {
    alert: 'Alert dialog',
    confirm: 'Confirmation dialog',
    form: 'Form dialog'
  }
};

/**
 * Common keyboard shortcuts and their handlers
 */
export const keyboardShortcuts = {
  ESCAPE: 'Escape',
  ENTER: 'Enter',
  TAB: 'Tab',
  ARROW_UP: 'ArrowUp',
  ARROW_DOWN: 'ArrowDown',
  SPACE: ' '
};

/**
 * Hook for keyboard navigation in lists and menus
 */
export const useKeyboardNavigation = (
  itemCount: number,
  onSelect: (index: number) => void,
  onClose?: () => void
) => {
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent) => {
      switch (event.key) {
        case keyboardShortcuts.ARROW_DOWN:
          event.preventDefault();
          setSelectedIndex(prev => (prev + 1) % itemCount);
          break;

        case keyboardShortcuts.ARROW_UP:
          event.preventDefault();
          setSelectedIndex(prev => (prev - 1 + itemCount) % itemCount);
          break;

        case keyboardShortcuts.ENTER:
          event.preventDefault();
          onSelect(selectedIndex);
          break;

        case keyboardShortcuts.ESCAPE:
          event.preventDefault();
          onClose?.();
          break;

        default:
          break;
      }
    },
    [itemCount, selectedIndex, onSelect, onClose]
  );

  return { selectedIndex, setSelectedIndex, handleKeyDown };
};

/**
 * Utility to manage focus for modal dialogs
 */
export const useFocusManager = (containerRef: React.RefObject<HTMLElement>) => {
  const savePreviousFocus = React.useRef<HTMLElement | null>(null);

  const focusFirstElement = React.useCallback(() => {
    if (!containerRef.current) return;

    const focusableElements = containerRef.current.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );

    if (focusableElements.length > 0) {
      (focusableElements[0] as HTMLElement).focus();
    }
  }, [containerRef]);

  const restoreFocus = React.useCallback(() => {
    savePreviousFocus.current?.focus();
  }, []);

  const trapFocus = React.useCallback(
    (event: KeyboardEvent) => {
      if (!containerRef.current || event.key !== keyboardShortcuts.TAB) return;

      const focusableElements = containerRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );

      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0] as HTMLElement;
      const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;
      const activeElement = document.activeElement;

      if (event.shiftKey) {
        if (activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        }
      } else {
        if (activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    },
    [containerRef]
  );

  const openModal = React.useCallback(() => {
    savePreviousFocus.current = document.activeElement as HTMLElement;
    focusFirstElement();
    document.addEventListener('keydown', trapFocus);
  }, [focusFirstElement, trapFocus]);

  const closeModal = React.useCallback(() => {
    document.removeEventListener('keydown', trapFocus);
    restoreFocus();
  }, [trapFocus, restoreFocus]);

  return { openModal, closeModal, focusFirstElement };
};

/**
 * Utility to announce messages to screen readers
 */
export const useScreenReaderAnnouncement = () => {
  const [announcement, setAnnouncement] = React.useState('');

  const announce = React.useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    setAnnouncement(message);
    // Clear after announcement is read
    setTimeout(() => setAnnouncement(''), 2000);
  }, []);

  const AnnouncementElement = () => (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
    >
      {announcement}
    </div>
  );

  return { announce, AnnouncementElement };
};

/**
 * Higher-order component to make a component keyboard accessible
 */
export const withKeyboardSupport = <P extends object>(
  Component: React.ComponentType<P & { onKeyDown?: (e: React.KeyboardEvent) => void }>
) => {
  const WrappedComponent = React.forwardRef<HTMLDivElement, P>((props, ref) => {
    const [isFocused, setIsFocused] = React.useState(false);

    const handleKeyDown = React.useCallback((e: React.KeyboardEvent) => {
      // Allow Enter and Space to trigger actions
      if (e.key === keyboardShortcuts.ENTER || e.key === keyboardShortcuts.SPACE) {
        e.preventDefault();
        // Trigger click event
        (e.target as HTMLElement).click?.();
      }
    }, []);

    return (
      <div
        ref={ref}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        className={isFocused ? 'ring-2 ring-blue-500 outline-none' : ''}
      >
        <Component {...(props as P)} />
      </div>
    );
  });
  
  WrappedComponent.displayName = `WithKeyboardSupport(${Component.displayName || Component.name || 'Component'})`;
  return WrappedComponent;
};

/**
 * Accessibility checker for development
 */
export const checkAccessibility = () => {
  if (process.env.NODE_ENV === 'production') return [];

  const issues: string[] = [];

  // Check for images without alt text
  document.querySelectorAll('img').forEach((img, index) => {
    if (!img.alt) {
      issues.push(`Image ${index} missing alt text: ${img.src}`);
    }
  });

  // Check for buttons without accessible text
  document.querySelectorAll('button').forEach((btn, index) => {
    const hasText = btn.textContent?.trim() || btn.getAttribute('aria-label');
    if (!hasText) {
      issues.push(`Button ${index} missing text or aria-label`);
    }
  });

  // Check for form inputs without labels
  document.querySelectorAll('input, textarea, select').forEach((input, index) => {
    const id = input.id;
    const hasLabel = id ? document.querySelector(`label[for="${id}"]`) : false;
    const hasAriaLabel = input.getAttribute('aria-label');

    if (!hasLabel && !hasAriaLabel) {
      issues.push(`Form input ${index} missing associated label`);
    }
  });

  // Check for proper heading hierarchy
  let previousLevel = 0;
  document.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading, index) => {
    const level = parseInt(heading.tagName[1]);
    if (level > previousLevel + 1) {
      issues.push(
        `Heading hierarchy issue: ${heading.tagName} found after ${
          previousLevel === 0 ? 'no heading' : `h${previousLevel}`
        }`
      );
    }
    previousLevel = level;
  });

  if (issues.length > 0) {
    console.warn('Accessibility Issues Found:');
    issues.forEach(issue => console.warn(`  ⚠️ ${issue}`));
  } else {
    console.log('✅ No major accessibility issues found');
  }

  return issues;
};
