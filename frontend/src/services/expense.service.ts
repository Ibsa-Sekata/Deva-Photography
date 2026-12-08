import api from './api';
import type { ApiResponse, ExpenseItem, ExpenseStats, PaginatedResult } from '../types';

export const EXPENSE_CATEGORIES = [
  'Equipment purchases',
  'Camera maintenance and repairs',
  'Studio rent',
  'Electricity and utilities',
  'Internet and communication',
  'Staff salaries',
  'Transportation',
  'Photography materials',
  'Printing and photo albums',
  'Marketing and advertising',
  'Software subscriptions',
  'Other expenses',
] as const;

export const EXPENSE_PAYMENT_METHODS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CARD', label: 'Card' },
  { value: 'MOBILE_MONEY', label: 'Mobile Money' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'OTHER', label: 'Other' },
] as const;

export interface AdminExpensesResponse extends PaginatedResult<ExpenseItem> {
  stats: ExpenseStats;
}

export async function fetchAdminExpenses(params?: {
  search?: string;
  category?: string;
  paymentMethod?: string;
  status?: 'ACTIVE' | 'VOIDED';
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}): Promise<AdminExpensesResponse> {
  const res = await api.get<ApiResponse<AdminExpensesResponse>>('/admin/expenses', {
    params,
  });
  return res.data.data!;
}

export async function fetchAdminExpenseDetail(id: string): Promise<ExpenseItem> {
  const res = await api.get<ApiResponse<{ expense: ExpenseItem }>>(`/admin/expenses/${id}`);
  return res.data.data!.expense;
}

export async function createAdminExpense(formData: FormData): Promise<ExpenseItem> {
  const res = await api.post<ApiResponse<{ expense: ExpenseItem }>>(
    '/admin/expenses',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return res.data.data!.expense;
}

export async function updateAdminExpense(
  id: string,
  formData: FormData
): Promise<ExpenseItem> {
  const res = await api.patch<ApiResponse<{ expense: ExpenseItem }>>(
    `/admin/expenses/${id}`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return res.data.data!.expense;
}

export async function voidAdminExpense(
  id: string,
  voidReason: string
): Promise<ExpenseItem> {
  const res = await api.patch<ApiResponse<{ expense: ExpenseItem }>>(
    `/admin/expenses/${id}/void`,
    { voidReason }
  );
  return res.data.data!.expense;
}

export async function deleteAdminExpense(id: string): Promise<void> {
  await api.delete(`/admin/expenses/${id}`);
}
