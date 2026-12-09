/**
 * Tests for quick wins features - error boundary, validation, accessibility
 */

import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { requestLogger } from '@/lib/requestLogger';
import { FormValidator, ValidationRule, validators } from '@/lib/validation';
import { checkAccessibility, ariaLabels } from '@/lib/accessibility';

describe('ErrorBoundary Component', () => {
  const ThrowError = ({ shouldThrow }: { shouldThrow: boolean }) => {
    if (shouldThrow) {
      throw new Error('Test error');
    }
    return <div>No error</div>;
  };

  it('should render children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <div>Test content</div>
      </ErrorBoundary>
    );

    expect(screen.getByText('Test content')).toBeInTheDocument();
  });

  it('should catch errors and display fallback UI', () => {
    // Suppress console.error for this test
    const consoleError = jest.spyOn(console, 'error').mockImplementation();

    render(
      <ErrorBoundary boundary="page">
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();

    consoleError.mockRestore();
  });

  it('should render different fallbacks based on boundary type', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();

    const { rerender } = render(
      <ErrorBoundary boundary="section">
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText(/this part of the page/i)).toBeInTheDocument();

    rerender(
      <ErrorBoundary boundary="component">
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText(/component error/i)).toBeInTheDocument();

    consoleError.mockRestore();
  });

  it('should call retry handler', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();

    const { rerender } = render(
      <ErrorBoundary boundary="page">
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    let shouldThrow = true;
    const retryButton = screen.getByText('Try Again');
    fireEvent.click(retryButton);

    // Rerender without error
    shouldThrow = false;
    rerender(
      <ErrorBoundary key="recovered" boundary="page">
        <ThrowError shouldThrow={shouldThrow} />
      </ErrorBoundary>
    );

    expect(screen.getByText('No error')).toBeInTheDocument();

    consoleError.mockRestore();
  });

  it('should call onError callback', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    const onErrorMock = jest.fn();

    render(
      <ErrorBoundary onError={onErrorMock}>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(onErrorMock).toHaveBeenCalled();

    consoleError.mockRestore();
  });
});

describe('Request Logger', () => {
  beforeEach(() => {
    requestLogger.clear();
  });

  it('should log requests with timing', () => {
    const startTime = Date.now();
    requestLogger.logRequest('GET', '/api/test', startTime, 200);

    const logs = requestLogger.getLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0].method).toBe('GET');
    expect(logs[0].url).toBe('/api/test');
    expect(logs[0].status).toBe(200);
    expect(logs[0].duration).toBeGreaterThanOrEqual(0);
  });

  it('should log errors', () => {
    const startTime = Date.now();
    requestLogger.logRequest('POST', '/api/test', startTime, 500, 'Server error');

    const logs = requestLogger.getLogs();
    expect(logs[0].error).toBe('Server error');
    expect(logs[0].status).toBe(500);
  });

  it('should filter logs by method', () => {
    const now = Date.now();
    requestLogger.logRequest('GET', '/api/users', now, 200);
    requestLogger.logRequest('POST', '/api/users', now, 201);
    requestLogger.logRequest('GET', '/api/posts', now, 200);

    const getRequests = requestLogger.getLogsByMethod('GET');
    expect(getRequests).toHaveLength(2);
    expect(getRequests.every(log => log.method === 'GET')).toBe(true);
  });

  it('should get error logs', () => {
    const now = Date.now();
    requestLogger.logRequest('GET', '/api/users', now, 200);
    requestLogger.logRequest('POST', '/api/users', now, 500, 'Error');
    requestLogger.logRequest('GET', '/api/posts', now, 404);

    const errorLogs = requestLogger.getErrorLogs();
    expect(errorLogs).toHaveLength(2);
    expect(errorLogs.every(log => log.status && log.status >= 400)).toBe(true);
  });

  it('should calculate statistics', () => {
    const now = Date.now();
    requestLogger.logRequest('GET', '/api/test', now, 200);
    requestLogger.logRequest('POST', '/api/test', now, 201);
    requestLogger.logRequest('GET', '/api/test', now, 500, 'Error');

    const stats = requestLogger.getStatistics();

    expect(stats?.totalRequests).toBe(3);
    expect(stats?.totalErrors).toBe(1);
    expect(stats?.methods.GET).toBe(2);
    expect(stats?.methods.POST).toBe(1);
  });

  it('should track max log limit', () => {
    const now = Date.now();
    const maxLogs = 100;

    // Log more than max
    for (let i = 0; i < maxLogs + 50; i++) {
      requestLogger.logRequest('GET', `/api/test${i}`, now, 200);
    }

    const logs = requestLogger.getLogs();
    expect(logs.length).toBeLessThanOrEqual(maxLogs);
  });

  it('should export logs as JSON', () => {
    const now = Date.now();
    requestLogger.logRequest('GET', '/api/test', now, 200);

    const json = requestLogger.export();
    const parsed = JSON.parse(json);

    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed[0].method).toBe('GET');
  });
});

describe('Form Validator', () => {
  it('should validate required field', () => {
    const validator = new FormValidator();
    validator.addField('email', [{ rule: ValidationRule.REQUIRED }]);
    validator.setValue('email', '');

    const errors = validator.validateField('email');
    expect(errors).toHaveLength(1);
    expect(errors[0].rule).toBe(ValidationRule.REQUIRED);
  });

  it('should validate email format', () => {
    const validator = new FormValidator();
    validator.addField('email', [{ rule: ValidationRule.EMAIL }]);

    validator.setValue('email', 'invalid-email');
    let errors = validator.validateField('email');
    expect(errors).toHaveLength(1);

    validator.setValue('email', 'valid@email.com');
    errors = validator.validateField('email');
    expect(errors).toHaveLength(0);
  });

  it('should validate string length', () => {
    const validator = new FormValidator();
    validator.addField('password', [
      { rule: ValidationRule.MIN_LENGTH, params: { min: 8 } },
      { rule: ValidationRule.MAX_LENGTH, params: { max: 20 } }
    ]);

    validator.setValue('password', 'short');
    let errors = validator.validateField('password');
    expect(errors).toHaveLength(1);

    validator.setValue('password', 'validPassword123');
    errors = validator.validateField('password');
    expect(errors).toHaveLength(0);

    validator.setValue('password', 'thisissuperlongpasswordthatexceedsmax');
    errors = validator.validateField('password');
    expect(errors).toHaveLength(1);
  });

  it('should validate numbers', () => {
    const validator = new FormValidator();
    validator.addField('age', [
      { rule: ValidationRule.MIN_VALUE, params: { min: 18 } },
      { rule: ValidationRule.MAX_VALUE, params: { max: 120 } }
    ]);

    validator.setValue('age', 16);
    let errors = validator.validateField('age');
    expect(errors).toHaveLength(1);

    validator.setValue('age', 25);
    errors = validator.validateField('age');
    expect(errors).toHaveLength(0);
  });

  it('should validate multiple fields', () => {
    const validator = new FormValidator();
    validator
      .addField('email', [{ rule: ValidationRule.REQUIRED }])
      .addField('password', [{ rule: ValidationRule.REQUIRED }]);

    validator.setValue('email', 'test@email.com');
    validator.setValue('password', '');

    const result = validator.validate();
    expect(result.isValid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].field).toBe('password');
  });

  it('should use custom error messages', () => {
    const validator = new FormValidator();
    validator.addField('email', [
      {
        rule: ValidationRule.REQUIRED,
        message: 'Email is mandatory'
      }
    ]);
    validator.setValue('email', '');

    const errors = validator.validateField('email');
    expect(errors[0].message).toBe('Email is mandatory');
  });
});

describe('Validators', () => {
  it('should validate required', () => {
    expect(validators.required('text')).toBe(true);
    expect(validators.required('')).toBe(false);
    expect(validators.required(null)).toBe(false);
    expect(validators.required([])).toBe(false);
    expect(validators.required([1])).toBe(true);
  });

  it('should validate email', () => {
    expect(validators.email('test@example.com')).toBe(true);
    expect(validators.email('invalid.email')).toBe(false);
    expect(validators.email('test@')).toBe(false);
  });

  it('should validate length', () => {
    expect(validators.minLength('test', 3)).toBe(true);
    expect(validators.minLength('test', 5)).toBe(false);
    expect(validators.maxLength('test', 5)).toBe(true);
    expect(validators.maxLength('test', 3)).toBe(false);
  });

  it('should validate pattern', () => {
    expect(validators.pattern('123', /^[0-9]+$/)).toBe(true);
    expect(validators.pattern('abc', /^[0-9]+$/)).toBe(false);
    expect(validators.pattern('test123', '^[a-z]+[0-9]+$')).toBe(true);
  });

  it('should validate numbers', () => {
    expect(validators.minValue(10, 5)).toBe(true);
    expect(validators.minValue(10, 15)).toBe(false);
    expect(validators.maxValue(10, 15)).toBe(true);
    expect(validators.maxValue(10, 5)).toBe(false);
  });

  it('should validate matching values', () => {
    expect(validators.match('password', 'password')).toBe(true);
    expect(validators.match('password', 'different')).toBe(false);
  });
});

describe('Accessibility Utilities', () => {
  it('should have aria labels', () => {
    expect(ariaLabels.button.close).toBe('Close dialog');
    expect(ariaLabels.input.email).toBe('Email address');
    expect(ariaLabels.dialog.confirm).toBe('Confirmation dialog');
  });

  it('should check accessibility issues', () => {
    // Create test DOM with accessibility issues
    const container = document.createElement('div');
    
    const img = document.createElement('img');
    img.src = 'test.png';
    // Missing alt text - this should be flagged
    container.appendChild(img);

    document.body.appendChild(container);

    const issues = checkAccessibility();

    // Should detect missing alt text
    expect(issues.some(issue => issue.includes('missing alt text'))).toBe(true);

    // Cleanup
    document.body.removeChild(container);
  });
});
