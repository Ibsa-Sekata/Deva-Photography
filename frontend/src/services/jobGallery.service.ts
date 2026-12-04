import api from './api';
import type {
  ApiResponse,
  GallerySummary,
  PhotoAsset,
  PhotoSelection,
  PhotographyJobSummary,
  RevisionRequest,
} from '../types';

export async function createAdminJob(
  bookingId: string,
  payload: {
    scheduledAt?: string | null;
    shootNotes?: string | null;
    photographerProfileId?: string;
  }
): Promise<PhotographyJobSummary> {
  const res = await api.post<ApiResponse<{ job: PhotographyJobSummary }>>(
    `/admin/bookings/${bookingId}/job`,
    payload
  );
  return res.data.data!.job;
}

export async function fetchAdminJobs(): Promise<PhotographyJobSummary[]> {
  const res = await api.get<ApiResponse<{ jobs: PhotographyJobSummary[] }>>('/admin/jobs');
  return res.data.data?.jobs ?? [];
}

export async function assignPhotographerToJob(
  jobId: string,
  payload: { photographerProfileId: string; replaceExisting?: boolean }
) {
  const res = await api.post<ApiResponse<{ assignment: unknown }>>(
    `/admin/jobs/${jobId}/assign`,
    payload
  );
  return res.data.data!;
}

export async function publishAdminGallery(
  jobId: string,
  payload: { mode: 'PREVIEW' | 'FINAL'; title?: string }
): Promise<GallerySummary> {
  const res = await api.patch<ApiResponse<{ gallery: GallerySummary }>>(
    `/admin/jobs/${jobId}/gallery/publish`,
    payload
  );
  return res.data.data!.gallery;
}

export async function fetchPhotographerJobs(): Promise<PhotographyJobSummary[]> {
  const res = await api.get<ApiResponse<{ jobs: PhotographyJobSummary[] }>>(
    '/photographer/jobs'
  );
  return res.data.data?.jobs ?? [];
}

export async function updatePhotographerJobProgress(
  jobId: string,
  payload: { status: string; shootNotes?: string | null }
): Promise<PhotographyJobSummary> {
  const res = await api.patch<ApiResponse<{ job: PhotographyJobSummary }>>(
    `/photographer/jobs/${jobId}/progress`,
    payload
  );
  return res.data.data!.job;
}

export async function uploadJobPhoto(
  jobId: string,
  formData: FormData
): Promise<PhotoAsset> {
  const res = await api.post<ApiResponse<{ asset: PhotoAsset }>>(
    `/jobs/${jobId}/photos`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return res.data.data!.asset;
}

export async function fetchJobPhotos(jobId: string): Promise<PhotoAsset[]> {
  const res = await api.get<ApiResponse<{ assets: PhotoAsset[] }>>(
    `/jobs/${jobId}/photos`
  );
  return res.data.data?.assets ?? [];
}

export async function updateRevisionStatus(
  revisionId: string,
  status: 'IN_PROGRESS' | 'COMPLETED' | 'DECLINED'
): Promise<RevisionRequest> {
  const res = await api.patch<ApiResponse<{ revision: RevisionRequest }>>(
    `/revisions/${revisionId}`,
    { status }
  );
  return res.data.data!.revision;
}

// ── Customer Galleries ────────────────────────────────────────────────────────

export async function fetchMyGalleries(): Promise<GallerySummary[]> {
  const res = await api.get<ApiResponse<{ galleries: GallerySummary[] }>>('/galleries');
  return res.data.data?.galleries ?? [];
}

export async function fetchMyGalleryDetail(id: string): Promise<GallerySummary> {
  const res = await api.get<ApiResponse<{ gallery: GallerySummary }>>(`/galleries/${id}`);
  return res.data.data!.gallery;
}

export async function addPhotoSelection(
  photoId: string,
  selectionType: 'FAVORITE' | 'FINAL_APPROVAL'
): Promise<PhotoSelection> {
  const res = await api.post<ApiResponse<{ selection: PhotoSelection }>>(
    `/photos/${photoId}/selections`,
    { selectionType }
  );
  return res.data.data!.selection;
}

export async function removePhotoSelection(
  photoId: string,
  selectionType: 'FAVORITE' | 'FINAL_APPROVAL'
): Promise<void> {
  await api.delete(`/photos/${photoId}/selections/${selectionType}`);
}

export async function submitRevisionRequest(
  photoId: string,
  description: string
): Promise<RevisionRequest> {
  const res = await api.post<ApiResponse<{ revision: RevisionRequest }>>(
    `/photos/${photoId}/revisions`,
    { description }
  );
  return res.data.data!.revision;
}
