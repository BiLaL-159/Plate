import type { ValidationRule, ValidationSchema } from '../middleware/validateRequest.js';
import { USER_ROLES } from '../models/user.js';

function required(fieldName: string): ValidationRule {
  return (value) => {
    if (typeof value !== 'string' || value.trim().length === 0) {
      return `${fieldName} is required`;
    }

    return null;
  };
}

const email: ValidationRule = (value) => {
  if (typeof value !== 'string') {
    return null;
  }

  const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim().toLowerCase());

  return isValid ? null : 'Email must be valid';
};

function minLength(fieldName: string, length: number): ValidationRule {
  return (value) => {
    if (typeof value !== 'string' || value.trim().length === 0) {
      return null;
    }

    if (value.length < length) {
      return `${fieldName} must be at least ${length} characters`;
    }

    return null;
  };
}

const role: ValidationRule = (value) => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null;
  }

  return USER_ROLES.includes(value as (typeof USER_ROLES)[number])
    ? null
    : 'Role must be customer or restaurant_owner';
};

export const signupSchema: ValidationSchema = {
  name: [required('Name'), minLength('Name', 2)],
  email: [required('Email'), email],
  password: [required('Password'), minLength('Password', 8)],
  role: [required('Role'), role],
};

export const loginSchema: ValidationSchema = {
  email: [required('Email'), email],
  password: [required('Password')],
};
