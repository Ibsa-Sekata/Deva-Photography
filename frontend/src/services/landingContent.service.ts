import api from './api';
import type { ApiResponse, PortfolioCategory, PortfolioItem, ServiceItem } from '../types';

export async function fetchAdminPortfolio(): Promise<PortfolioItem[]> {
  const res = await api.get<ApiResponse<{ items: PortfolioItem[] }>>(
    '/admin/landing/portfolio'
  );
  return res.data.data?.items ?? [];
}

export async function createAdminPortfolioItem(formData: FormData): Promise<PortfolioItem> {
  const res = await api.post<ApiResponse<{ item: PortfolioItem }>>(
    '/admin/landing/portfolio',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return res.data.data!.item;
}

export async function updateAdminPortfolioItem(
  id: string,
  payload: {
    title?: string;
    subtitle?: string | null;
    category?: PortfolioCategory;
    altText?: string | null;
    objectPosition?: string;
    naturalOrientation?: 'landscape' | 'portrait';
    displayOrder?: number;
    isActive?: boolean;
  }
): Promise<PortfolioItem> {
  const res = await api.patch<ApiResponse<{ item: PortfolioItem }>>(
    `/admin/landing/portfolio/${id}`,
    payload
  );
  return res.data.data!.item;
}

export async function replaceAdminPortfolioImage(
  id: string,
  formData: FormData
): Promise<PortfolioItem> {
  const res = await api.post<ApiResponse<{ item: PortfolioItem }>>(
    `/admin/landing/portfolio/${id}/image`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return res.data.data!.item;
}

export async function reorderAdminPortfolioItems(
  orderedIds: string[]
): Promise<PortfolioItem[]> {
  const res = await api.patch<ApiResponse<{ items: PortfolioItem[] }>>(
    '/admin/landing/portfolio/reorder',
    { orderedIds }
  );
  return res.data.data?.items ?? [];
}

export async function deleteAdminPortfolioItem(id: string): Promise<void> {
  await api.delete(`/admin/landing/portfolio/${id}`);
}

export async function uploadAdminServiceImage(
  serviceId: string,
  formData: FormData
): Promise<ServiceItem> {
  const res = await api.post<ApiResponse<{ service: ServiceItem }>>(
    `/admin/services/${serviceId}/image`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return res.data.data!.service;
}

export async function removeAdminServiceImage(serviceId: string): Promise<ServiceItem> {
  const res = await api.delete<ApiResponse<{ service: ServiceItem }>>(
    `/admin/services/${serviceId}/image`
  );
  return res.data.data!.service;
}
