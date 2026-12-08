import api from './api';
import type {
  ApiResponse,
  PaginatedResult,
  ServiceItem,
  ServicePackage,
  StudioBankAccount,
  StudioSettings,
  User,
  UserRole,
} from '../types';

// ── Users & Staff ─────────────────────────────────────────────────────────────

export async function fetchAdminUsers(params?: {
  role?: UserRole | '';
  isActive?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<User>> {
  const res = await api.get<ApiResponse<PaginatedResult<User>>>('/admin/users', { params });
  return res.data.data!;
}

export async function createAdminUser(payload: {
  fullName: string;
  email?: string | null;
  phone?: string | null;
  telegramUsername?: string | null;
  password: string;
  role: UserRole;
  mustChangePassword?: boolean;
  address?: string | null;
  preferredContactMethod?: string | null;
}): Promise<User> {
  const res = await api.post<ApiResponse<{ user: User }>>('/admin/users', payload);
  return res.data.data!.user;
}

export async function updateAdminUser(
  id: string,
  payload: Record<string, unknown>
): Promise<User> {
  const res = await api.patch<ApiResponse<{ user: User }>>(`/admin/users/${id}`, payload);
  return res.data.data!.user;
}

export async function deactivateAdminUser(id: string): Promise<User> {
  const res = await api.patch<ApiResponse<{ user: User }>>(`/admin/users/${id}/deactivate`);
  return res.data.data!.user;
}

export async function reactivateAdminUser(id: string): Promise<User> {
  const res = await api.patch<ApiResponse<{ user: User }>>(`/admin/users/${id}/reactivate`);
  return res.data.data!.user;
}

export interface UserDeleteSummary {
  userId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: UserRole;
  counts: {
    bookings: number;
    appointments: number;
    invoices: number;
    payments: number;
    statements: number;
    quotations: number;
    contracts: number;
    externalDeliveries: number;
    feedback: number;
    receipts: number;
    paymentVerificationEvents: number;
    notifications: number;
    otherRecords: number;
  };
}

export async function fetchAdminUserDeleteSummary(id: string): Promise<UserDeleteSummary> {
  const res = await api.get<ApiResponse<UserDeleteSummary>>(`/admin/users/${id}/delete-summary`);
  return res.data.data!;
}

export async function deleteAdminUser(id: string): Promise<void> {
  await api.delete(`/admin/users/${id}`);
}

// ── Services & Packages ───────────────────────────────────────────────────────

export async function fetchAdminServices(isActive?: boolean): Promise<ServiceItem[]> {
  const res = await api.get<ApiResponse<{ services: ServiceItem[] }>>('/admin/services', {
    params: isActive !== undefined ? { isActive: String(isActive) } : undefined,
  });
  return res.data.data?.services ?? [];
}

export async function createAdminService(payload: {
  name: string;
  description?: string | null;
  basePrice?: number | null;
  durationMinutes?: number | null;
  isActive?: boolean;
}): Promise<ServiceItem> {
  const res = await api.post<ApiResponse<{ service: ServiceItem }>>('/admin/services', payload);
  return res.data.data!.service;
}

export async function updateAdminService(
  id: string,
  payload: {
    name?: string;
    description?: string | null;
    basePrice?: number | null;
    durationMinutes?: number | null;
    isActive?: boolean;
  }
): Promise<ServiceItem> {
  const res = await api.patch<ApiResponse<{ service: ServiceItem }>>(
    `/admin/services/${id}`,
    payload
  );
  return res.data.data!.service;
}

export async function toggleAdminServiceStatus(
  id: string,
  activate: boolean
): Promise<ServiceItem> {
  const action = activate ? 'reactivate' : 'deactivate';
  const res = await api.patch<ApiResponse<{ service: ServiceItem }>>(
    `/admin/services/${id}/${action}`
  );
  return res.data.data!.service;
}

export async function createAdminPackage(
  serviceId: string,
  payload: {
    name: string;
    description?: string | null;
    price: number;
    includedPhotos?: number | null;
    durationMinutes?: number | null;
    isActive?: boolean;
  }
): Promise<ServicePackage> {
  const res = await api.post<ApiResponse<{ package: ServicePackage }>>(
    `/admin/services/${serviceId}/packages`,
    payload
  );
  return res.data.data!.package;
}

export async function updateAdminPackage(
  packageId: string,
  payload: {
    name?: string;
    description?: string | null;
    price?: number;
    includedPhotos?: number | null;
    durationMinutes?: number | null;
    isActive?: boolean;
  }
): Promise<ServicePackage> {
  const res = await api.patch<ApiResponse<{ package: ServicePackage }>>(
    `/admin/packages/${packageId}`,
    payload
  );
  return res.data.data!.package;
}

export async function toggleAdminPackageStatus(
  packageId: string,
  activate: boolean
): Promise<ServicePackage> {
  const action = activate ? 'reactivate' : 'deactivate';
  const res = await api.patch<ApiResponse<{ package: ServicePackage }>>(
    `/admin/packages/${packageId}/${action}`
  );
  return res.data.data!.package;
}

export interface ServiceDeleteSummary {
  serviceId: string;
  name: string;
  counts: {
    packages: number;
    bookings: number;
    invoices: number;
    payments: number;
  };
}

export interface PackageDeleteSummary {
  packageId: string;
  name: string;
  serviceName: string;
  counts: {
    linkedBookings: number;
  };
}

export async function fetchAdminServiceDeleteSummary(id: string): Promise<ServiceDeleteSummary> {
  const res = await api.get<ApiResponse<ServiceDeleteSummary>>(
    `/admin/services/${id}/delete-summary`
  );
  return res.data.data!;
}

export async function fetchAdminPackageDeleteSummary(
  packageId: string
): Promise<PackageDeleteSummary> {
  const res = await api.get<ApiResponse<PackageDeleteSummary>>(
    `/admin/packages/${packageId}/delete-summary`
  );
  return res.data.data!;
}

export async function deleteAdminService(id: string): Promise<void> {
  await api.delete(`/admin/services/${id}`);
}

export async function deleteAdminPackage(packageId: string): Promise<void> {
  await api.delete(`/admin/packages/${packageId}`);
}

// ── Studio Settings & Bank Accounts ───────────────────────────────────────────

export async function fetchStudioSettings(): Promise<StudioSettings> {
  const res = await api.get<ApiResponse<{ settings: StudioSettings }>>('/admin/settings');
  return res.data.data!.settings;
}

export async function updateStudioSettings(
  payload: Partial<{
    studioName: string;
    studioPhone: string | null;
    studioEmail: string | null;
    studioAddress: string | null;
    depositPercentage: number;
    currencyCode: string;
    maxReceiptSizeMb: number;
    acceptedReceiptFormats: string[];
    workingDays: number[];
    workStartTime: string;
    workEndTime: string;
    defaultAppointmentDurationMinutes: number;
    maxConcurrentBookings: number;
    includedRevisionRounds: number;
    paymentReviewTargetHours: number;
  }>
): Promise<StudioSettings> {
  const res = await api.patch<ApiResponse<{ settings: StudioSettings }>>(
    '/admin/settings',
    payload
  );
  return res.data.data!.settings;
}

export async function fetchAdminBankAccounts(): Promise<StudioBankAccount[]> {
  const res = await api.get<ApiResponse<{ bankAccounts: StudioBankAccount[] }>>(
    '/admin/bank-accounts'
  );
  return res.data.data?.bankAccounts ?? [];
}

export async function createAdminBankAccount(payload: {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  branchName?: string | null;
  instructions?: string | null;
  isActive?: boolean;
}): Promise<StudioBankAccount> {
  const res = await api.post<ApiResponse<{ bankAccount: StudioBankAccount }>>(
    '/admin/bank-accounts',
    payload
  );
  return res.data.data!.bankAccount;
}

export async function updateAdminBankAccount(
  id: string,
  payload: {
    bankName?: string;
    accountHolder?: string;
    accountNumber?: string;
    branchName?: string | null;
    instructions?: string | null;
    isActive?: boolean;
  }
): Promise<StudioBankAccount> {
  const res = await api.patch<ApiResponse<{ bankAccount: StudioBankAccount }>>(
    `/admin/bank-accounts/${id}`,
    payload
  );
  return res.data.data!.bankAccount;
}

export async function toggleAdminBankAccountStatus(
  id: string,
  activate: boolean
): Promise<StudioBankAccount> {
  const action = activate ? 'reactivate' : 'deactivate';
  const res = await api.patch<ApiResponse<{ bankAccount: StudioBankAccount }>>(
    `/admin/bank-accounts/${id}/${action}`
  );
  return res.data.data!.bankAccount;
}

export async function deleteAdminBankAccount(id: string): Promise<void> {
  await api.delete(`/admin/bank-accounts/${id}`);
}

export async function fetchCustomerBankAccounts(): Promise<StudioBankAccount[]> {
  const res = await api.get<ApiResponse<{ bankAccounts: StudioBankAccount[] }>>(
    '/bank-accounts'
  );
  return res.data.data?.bankAccounts ?? [];
}
