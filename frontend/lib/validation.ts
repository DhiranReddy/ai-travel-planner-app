/**
 * Input validation utilities with real-time feedback
 */

import React from 'react';

export enum ValidationRule {
  REQUIRED = 'required',
  EMAIL = 'email',
  MIN_LENGTH = 'minLength',
  MAX_LENGTH = 'maxLength',
  PATTERN = 'pattern',
  MIN_VALUE = 'minValue',
  MAX_VALUE = 'maxValue',
  MATCH = 'match',
  CUSTOM = 'custom'
}

export interface ValidationError {
  field: string;
  rule: ValidationRule;
  message: string;
}

export interface ValidatorRule {
  rule: ValidationRule;
  params?: any;
  message?: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}

/**
 * Core validation functions
 */
export const validators = {
  required: (value: any): boolean => {
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    return value !== null && value !== undefined;
  },

  email: (value: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value);
  },

  minLength: (value: string, min: number): boolean => {
    return value.length >= min;
  },

  maxLength: (value: string, max: number): boolean => {
    return value.length <= max;
  },

  pattern: (value: string, pattern: RegExp | string): boolean => {
    const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
    return regex.test(value);
  },

  minValue: (value: number, min: number): boolean => {
    return value >= min;
  },

  maxValue: (value: number, max: number): boolean => {
    return value <= max;
  },

  match: (value1: string, value2: string): boolean => {
    return value1 === value2;
  }
};

/**
 * Default error messages
 */
export const defaultMessages: Record<ValidationRule, string> = {
  [ValidationRule.REQUIRED]: 'This field is required',
  [ValidationRule.EMAIL]: 'Please enter a valid email address',
  [ValidationRule.MIN_LENGTH]: 'Must be at least {min} characters',
  [ValidationRule.MAX_LENGTH]: 'Cannot exceed {max} characters',
  [ValidationRule.PATTERN]: 'Invalid format',
  [ValidationRule.MIN_VALUE]: 'Must be at least {min}',
  [ValidationRule.MAX_VALUE]: 'Cannot exceed {max}',
  [ValidationRule.MATCH]: 'Values do not match',
  [ValidationRule.CUSTOM]: 'Invalid value'
};

/**
 * Form validator class
 */
export class FormValidator {
  private rules: Record<string, ValidatorRule[]> = {};
  private values: Record<string, any> = {};

  addField(field: string, rules: ValidatorRule[]): this {
    this.rules[field] = rules;
    return this;
  }

  setValue(field: string, value: any): this {
    this.values[field] = value;
    return this;
  }

  setValues(values: Record<string, any>): this {
    this.values = { ...this.values, ...values };
    return this;
  }

  /**
   * Validate a single field
   */
  validateField(field: string): ValidationError[] {
    const fieldRules = this.rules[field];
    if (!fieldRules) return [];

    const value = this.values[field];
    const errors: ValidationError[] = [];

    for (const rule of fieldRules) {
      const isValid = this.executeRule(field, value, rule);
      if (!isValid) {
        errors.push({
          field,
          rule: rule.rule,
          message: this.getErrorMessage(rule)
        });
      }
    }

    return errors;
  }

  /**
   * Validate all fields
   */
  validate(): ValidationResult {
    const allErrors: ValidationError[] = [];

    for (const field of Object.keys(this.rules)) {
      const fieldErrors = this.validateField(field);
      allErrors.push(...fieldErrors);
    }

    return {
      isValid: allErrors.length === 0,
      errors: allErrors
    };
  }

  /**
   * Execute a single validation rule
   */
  private executeRule(field: string, value: any, rule: ValidatorRule): boolean {
    switch (rule.rule) {
      case ValidationRule.REQUIRED:
        return validators.required(value);

      case ValidationRule.EMAIL:
        return !value || validators.email(value);

      case ValidationRule.MIN_LENGTH:
        return !value || validators.minLength(value, rule.params?.min || 0);

      case ValidationRule.MAX_LENGTH:
        return !value || validators.maxLength(value, rule.params?.max || Infinity);

      case ValidationRule.PATTERN:
        return !value || validators.pattern(value, rule.params?.pattern);

      // 0 is a real number to check, so only skip truly empty values here.
      case ValidationRule.MIN_VALUE:
        return value === null || value === undefined || value === '' || validators.minValue(value, rule.params?.min ?? 0);

      case ValidationRule.MAX_VALUE:
        return value === null || value === undefined || value === '' || validators.maxValue(value, rule.params?.max ?? Infinity);

      case ValidationRule.MATCH:
        return !value || validators.match(value, this.values[rule.params?.field]);

      case ValidationRule.CUSTOM:
        return !value || rule.params?.validate(value);

      default:
        return true;
    }
  }

  /**
   * Get error message for a rule
   */
  private getErrorMessage(rule: ValidatorRule): string {
    if (rule.message) return rule.message;

    let message = defaultMessages[rule.rule];

    // Replace placeholders
    if (rule.params) {
      message = message.replace('{min}', rule.params.min || '');
      message = message.replace('{max}', rule.params.max || '');
    }

    return message;
  }

  /**
   * Get errors for a specific field
   */
  getFieldErrors(field: string): string[] {
    return this.validateField(field).map(e => e.message);
  }

  /**
   * Check if a specific field is valid
   */
  isFieldValid(field: string): boolean {
    return this.validateField(field).length === 0;
  }
}

/**
 * React hook for form validation
 */
export const useFormValidator = (initialRules: Record<string, ValidatorRule[]> = {}) => {
  const [validator] = React.useState(() => {
    const v = new FormValidator();
    for (const [field, rules] of Object.entries(initialRules)) {
      v.addField(field, rules);
    }
    return v;
  });

  const [errors, setErrors] = React.useState<Record<string, string[]>>({});

  const validateField = React.useCallback((field: string, value: any) => {
    validator.setValue(field, value);
    const fieldErrors = validator.getFieldErrors(field);
    setErrors(prev => ({
      ...prev,
      [field]: fieldErrors
    }));
    return fieldErrors.length === 0;
  }, [validator]);

  const validateAll = React.useCallback((values: Record<string, any>) => {
    validator.setValues(values);
    const result = validator.validate();
    
    const errorMap: Record<string, string[]> = {};
    for (const error of result.errors) {
      if (!errorMap[error.field]) {
        errorMap[error.field] = [];
      }
      errorMap[error.field].push(error.message);
    }
    
    setErrors(errorMap);
    return result.isValid;
  }, [validator]);

  const hasError = React.useCallback((field: string): boolean => {
    return (errors[field] ?? []).length > 0;
  }, [errors]);

  const getError = React.useCallback((field: string): string => {
    return (errors[field] ?? [])[0] ?? '';
  }, [errors]);

  const clearField = React.useCallback((field: string) => {
    setErrors(prev => {
      const updated = { ...prev };
      delete updated[field];
      return updated;
    });
  }, []);

  const clearAll = React.useCallback(() => {
    setErrors({});
  }, []);

  return {
    validateField,
    validateAll,
    hasError,
    getError,
    clearField,
    clearAll,
    errors
  };
};
