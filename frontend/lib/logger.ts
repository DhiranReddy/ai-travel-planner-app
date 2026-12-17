/**
 * Comprehensive logging utility for the frontend application
 * Provides structured logging with levels, context, and console formatting
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'success';

interface LogContext {
  component?: string;
  action?: string;
  userId?: string;
  tripId?: string;
  [key: string]: any;
}

class Logger {
  private isDevelopment = process.env.NODE_ENV === 'development';
  // Production keeps only warnings and errors: no request logs, no API shapes or IDs.
  private enabledLevels: Set<LogLevel> = new Set(
    process.env.NODE_ENV === 'production' ? ['warn', 'error'] : ['info', 'warn', 'error', 'success'],
  );
  private readonly maxStringLength = 1000;
  private readonly maxArrayPreview = 5;
  private readonly maxObjectKeys = 12;
  private readonly maxDepth = 2;

  constructor() {
    // In development, enable all log levels
    if (this.isDevelopment) {
      this.enabledLevels.add('debug');
    }
  }

  private formatMessage(level: LogLevel, message: string, context?: LogContext): string {
    const timestamp = new Date().toISOString();
    const emoji = this.getEmoji(level);
    const levelStr = level.toUpperCase().padEnd(7);
    
    let formatted = `${timestamp} ${emoji} [${levelStr}]`;
    
    if (context?.component) {
      formatted += ` [${context.component}]`;
    }
    
    if (context?.action) {
      formatted += ` {${context.action}}`;
    }
    
    formatted += ` ${message}`;
    
    return formatted;
  }

  private getEmoji(level: LogLevel): string {
    const emojis = {
      debug: '🔍',
      info: 'ℹ️',
      warn: '⚠️',
      error: '❌',
      success: '✅'
    };
    return emojis[level];
  }

  private getStyle(level: LogLevel): string {
    const styles = {
      debug: 'color: #6b7280',
      info: 'color: #3b82f6',
      warn: 'color: #f59e0b',
      error: 'color: #ef4444; font-weight: bold',
      success: 'color: #10b981; font-weight: bold'
    };
    return styles[level];
  }

  private summarizeData(data: any, depth = 0, seen = new WeakSet<object>()): any {
    if (data == null) return data;
    const dataType = typeof data;
    if (dataType === 'number' || dataType === 'boolean') return data;

    if (dataType === 'string') {
      if (data.length <= this.maxStringLength) return data;
      return `${data.slice(0, this.maxStringLength)}... [truncated ${data.length - this.maxStringLength} chars]`;
    }

    if (dataType === 'function') return '[Function]';

    if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) {
      return `[ArrayBuffer byteLength=${data.byteLength}]`;
    }

    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(data)) {
      const ctor = data?.constructor?.name || 'TypedArray';
      const length = (data as unknown as ArrayLike<unknown>).length ?? 'unknown';
      return `[${ctor} length=${length}]`;
    }

    if (Array.isArray(data)) {
      if (depth >= this.maxDepth) return `[Array(${data.length})]`;
      return {
        __type: 'array',
        length: data.length,
        preview: data.slice(0, this.maxArrayPreview).map((item) => this.summarizeData(item, depth + 1, seen)),
        truncated: data.length > this.maxArrayPreview,
      };
    }

    if (dataType === 'object') {
      if (seen.has(data)) return '[Circular]';
      seen.add(data);

      if (depth >= this.maxDepth) {
        const ctor = data?.constructor?.name;
        return `[${ctor || 'Object'}]`;
      }

      const entries = Object.entries(data);
      // Never print secrets (login/register forms pass whole form objects here).
      const trimmedEntries = entries.slice(0, this.maxObjectKeys).map(([k, v]) => [
        k,
        /password|token|secret/i.test(k) ? '[redacted]' : this.summarizeData(v, depth + 1, seen),
      ]);
      const out = Object.fromEntries(trimmedEntries);
      if (entries.length > this.maxObjectKeys) {
        (out as any).__truncatedKeys = entries.length - this.maxObjectKeys;
      }
      return out;
    }

    return String(data);
  }

  private log(level: LogLevel, message: string, context?: LogContext, data?: any) {
    if (!this.enabledLevels.has(level)) {
      return;
    }

    if (!this.isDevelopment && process.env.NODE_ENV === 'production') {
      // Plain one-line message; request data stays out of the production console.
      (level === 'error' ? console.error : console.warn)(`[WandrAI] ${message}`);
      if (level === 'error') this.sendToRemote(level, message, context, data);
      return;
    }

    const formatted = this.formatMessage(level, message, context);
    const style = this.getStyle(level);
    const safeData = data !== undefined ? this.summarizeData(data) : undefined;

    // Console output with styling
    if (safeData !== undefined) {
      console.log(`%c${formatted}`, style, safeData);
    } else {
      console.log(`%c${formatted}`, style);
    }

    // Send to external logging service in production (if needed)
    if (!this.isDevelopment && level === 'error') {
      this.sendToRemote(level, message, context, data);
    }
  }

  private sendToRemote(level: LogLevel, message: string, context?: LogContext, data?: any) {
    // TODO: Implement remote logging service integration
    // Example: Send to Sentry, LogRocket, or custom endpoint
  }

  /**
   * Log debug information (development only)
   */
  debug(message: string, context?: LogContext, data?: any) {
    this.log('debug', message, context, data);
  }

  /**
   * Log informational messages
   */
  info(message: string, context?: LogContext, data?: any) {
    this.log('info', message, context, data);
  }

  /**
   * Log warning messages
   */
  warn(message: string, context?: LogContext, data?: any) {
    this.log('warn', message, context, data);
  }

  /**
   * Log error messages
   */
  error(message: string, context?: LogContext, data?: any) {
    this.log('error', message, context, data);
  }

  /**
   * Log success messages
   */
  success(message: string, context?: LogContext, data?: any) {
    this.log('success', message, context, data);
  }

  /**
   * Log API request
   */
  apiRequest(method: string, url: string, context?: LogContext) {
    this.info(`→ ${method} ${url}`, { ...context, action: 'API_REQUEST' });
  }

  /**
   * Log API response
   */
  apiResponse(method: string, url: string, status: number, duration: number, context?: LogContext) {
    const emoji = status >= 200 && status < 300 ? '✓' : '✗';
    this.info(
      `← ${emoji} ${method} ${url} (${status}) - ${duration}ms`,
      { ...context, action: 'API_RESPONSE' }
    );
  }

  /**
   * Log API error
   */
  apiError(method: string, url: string, error: any, context?: LogContext) {
    this.error(
      `← ✗ ${method} ${url} failed: ${error.message || error}`,
      { ...context, action: 'API_ERROR' },
      error
    );
  }

  /**
   * Log user action
   */
  userAction(action: string, details?: string, context?: LogContext) {
    this.info(
      `User action: ${action}${details ? ` - ${details}` : ''}`,
      { ...context, action: 'USER_ACTION' }
    );
  }

  /**
   * Log navigation
   */
  navigate(from: string, to: string, context?: LogContext) {
    this.info(`Navigation: ${from} → ${to}`, { ...context, action: 'NAVIGATION' });
  }

  /**
   * Log component lifecycle
   */
  componentMount(component: string, context?: LogContext) {
    this.debug(`Component mounted`, { ...context, component, action: 'MOUNT' });
  }

  /**
   * Log component lifecycle
   */
  componentUnmount(component: string, context?: LogContext) {
    this.debug(`Component unmounted`, { ...context, component, action: 'UNMOUNT' });
  }

  /**
   * Log state change
   */
  stateChange(stateName: string, oldValue: any, newValue: any, context?: LogContext) {
    this.debug(
      `State change: ${stateName}`,
      { ...context, action: 'STATE_CHANGE' },
      { old: oldValue, new: newValue }
    );
  }

  /**
   * Log form submission
   */
  formSubmit(formName: string, data?: any, context?: LogContext) {
    this.info(`Form submitted: ${formName}`, { ...context, action: 'FORM_SUBMIT' }, data);
  }

  /**
   * Log form validation error
   */
  formValidationError(formName: string, errors: any, context?: LogContext) {
    this.warn(
      `Form validation failed: ${formName}`,
      { ...context, action: 'FORM_VALIDATION_ERROR' },
      errors
    );
  }

  /**
   * Performance timing
   */
  performanceMark(label: string) {
    if (this.isDevelopment && typeof performance !== 'undefined') {
      performance.mark(label);
    }
  }

  /**
   * Performance measure
   */
  performanceMeasure(name: string, startMark: string, endMark: string) {
    if (this.isDevelopment && typeof performance !== 'undefined') {
      try {
        performance.measure(name, startMark, endMark);
        const measure = performance.getEntriesByName(name)[0];
        this.debug(`Performance: ${name} - ${measure.duration.toFixed(2)}ms`, {
          action: 'PERFORMANCE'
        });
      } catch (error) {
        // Marks might not exist
      }
    }
  }
}

// Export singleton instance
export const logger = new Logger();

// Export class for custom instances if needed
export { Logger };
export type { LogLevel, LogContext };
