/**
 * Request logging utility for tracking API calls, latency, and errors
 */

export interface RequestLog {
  timestamp: number;
  method: string;
  url: string;
  status?: number;
  duration: number;
  error?: string;
  headers?: Record<string, string>;
}

class RequestLogger {
  private logs: RequestLog[] = [];
  private maxLogs: number = 100;
  private enableConsoleLogging: boolean = true;

  constructor(enableConsole: boolean = true) {
    this.enableConsoleLogging = enableConsole;
  }

  /**
   * Log an API request
   */
  logRequest(
    method: string,
    url: string,
    startTime: number,
    status?: number,
    error?: string
  ): RequestLog {
    const duration = Date.now() - startTime;
    const log: RequestLog = {
      timestamp: startTime,
      method,
      url,
      duration,
      status,
      error
    };

    this.logs.push(log);

    // Keep only the last N logs
    if (this.logs.length > this.maxLogs) {
      this.logs.shift();
    }

    // Console logging
    if (this.enableConsoleLogging) {
      this.logToConsole(log);
    }

    return log;
  }

  /**
   * Log to console with styling
   */
  private logToConsole(log: RequestLog): void {
    const statusColor = log.status
      ? log.status < 400
        ? 'color: green;'
        : 'color: red;'
      : 'color: orange;';

    const durationColor = log.duration > 1000 ? 'color: red;' : 'color: green;';

    const time = new Date(log.timestamp).toLocaleTimeString();
    console.log(
      `%c[${time}] %c${log.method} ${log.url}%c${log.status ? ` ${log.status}` : ''}%c${log.duration}ms`,
      'color: gray;',
      statusColor + 'font-weight: bold;',
      statusColor,
      durationColor
    );

    if (log.error) {
      console.error(`  Error: ${log.error}`);
    }
  }

  /**
   * Get all logs
   */
  getLogs(): RequestLog[] {
    return [...this.logs];
  }

  /**
   * Get logs filtered by method
   */
  getLogsByMethod(method: string): RequestLog[] {
    return this.logs.filter(log => log.method === method);
  }

  /**
   * Get logs with errors
   */
  getErrorLogs(): RequestLog[] {
    return this.logs.filter(log => log.error || (log.status && log.status >= 400));
  }

  /**
   * Get performance statistics
   */
  getStatistics() {
    if (this.logs.length === 0) {
      return null;
    }

    const durations = this.logs.map(log => log.duration);
    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
    const maxDuration = Math.max(...durations);
    const minDuration = Math.min(...durations);

    const errors = this.getErrorLogs().length;
    const total = this.logs.length;

    return {
      totalRequests: total,
      totalErrors: errors,
      errorRate: ((errors / total) * 100).toFixed(2) + '%',
      avgDuration: Math.round(avgDuration),
      maxDuration,
      minDuration,
      methods: {
        GET: this.getLogsByMethod('GET').length,
        POST: this.getLogsByMethod('POST').length,
        PUT: this.getLogsByMethod('PUT').length,
        DELETE: this.getLogsByMethod('DELETE').length,
        PATCH: this.getLogsByMethod('PATCH').length
      }
    };
  }

  /**
   * Clear all logs
   */
  clear(): void {
    this.logs = [];
  }

  /**
   * Export logs as JSON
   */
  export(): string {
    return JSON.stringify(this.logs, null, 2);
  }

  /**
   * Print summary to console
   */
  printSummary(): void {
    const stats = this.getStatistics();
    if (!stats) {
      console.log('No request logs available');
      return;
    }

    console.group('📊 Request Statistics');
    console.table({
      'Total Requests': stats.totalRequests,
      'Total Errors': stats.totalErrors,
      'Error Rate': stats.errorRate,
      'Avg Duration (ms)': stats.avgDuration,
      'Max Duration (ms)': stats.maxDuration,
      'Min Duration (ms)': stats.minDuration
    });
    console.table(stats.methods);
    console.groupEnd();
  }
}

// Global logger instance
export const requestLogger = new RequestLogger(
  process.env.NODE_ENV === 'development'
);

export default RequestLogger;
