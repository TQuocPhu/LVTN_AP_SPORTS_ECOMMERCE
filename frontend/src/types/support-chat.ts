export type SupportConversationStatus = 'WAITING' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type SupportSenderRole = 'CUSTOMER' | 'STAFF' | 'SYSTEM';
export type SupportReportStatus = 'PENDING' | 'PROCESSED' | 'REJECTED';

export interface SupportUserSummary {
  id: number;
  name: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  role?: string;
}

export interface SupportConversation {
  id: number;
  customerId: number;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  customerAvatar?: string;
  staffId?: number;
  staffName?: string;
  staffAvatar?: string;
  orderId?: number;
  orderCode?: string;
  subject: string;
  status: SupportConversationStatus;
  createdAt: string;
  lastMessageAt: string;
  acceptedAt?: string;
  closedAt?: string;
  rating?: number;
  feedbackNote?: string;
  unreadCount?: number;
  hasPendingReport?: boolean;
  pendingReportId?: number;
  pendingReportReason?: string;
  pendingReportEvidenceUrls?: string[];
  pendingReportedByStaffName?: string;
  pendingReportCreatedAt?: string;
}

export interface SupportMessage {
  id: number;
  conversationId: number;
  senderId?: number;
  senderName: string;
  senderRole: SupportSenderRole;
  senderAvatar?: string;
  content?: string;
  attachmentUrl?: string;
  isViolation?: boolean;
  violationReason?: string;
  maskedContent?: string;
  originalContent?: string;
  conversationStatus?: SupportConversationStatus;
  orderId?: number;
  orderCode?: string;
  createdAt: string;
}

export interface SupportReport {
  id: number;
  conversationId: number;
  conversationStatus?: SupportConversationStatus;
  reportedCustomerId: number;
  reportedCustomerName: string;
  reportedCustomerEmail: string;
  customerStatus?: string;
  reportedCustomerAvatar?: string;
  reportedByStaffId: number;
  reportedByStaffName: string;
  reason: string;
  evidenceImageUrls?: string | string[];
  evidenceUrls?: string[];
  status: SupportReportStatus;
  createdAt: string;
  processedAt?: string;
  processedByAdminId?: number;
  processedByAdminName?: string;
  resolvedAt?: string;
  resolvedByAdminName?: string;
  adminNote?: string;
}

export interface SupportReportSummary {
  total: number;
  pending: number;
  processed: number;
  rejected: number;
}

export interface SupportReportListQuery {
  status?: string;
  keyword?: string;
  page?: number;
  size?: number;
}

export interface SupportReportPageData {
  content: SupportReport[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface CreateConversationRequest {
  subject?: string;
  orderId?: number;
}

export interface SendSupportMessageRequest {
  content?: string;
  attachmentUrl?: string;
  orderId?: number;
}

export interface RateConversationRequest {
  rating: number;
  feedbackNote?: string;
}

export interface CreateSupportReportRequest {
  reason: string;
  evidenceImageUrls?: string[];
}

export interface ProcessSupportReportRequest {
  banCustomer: boolean;
  adminNote?: string;
}

export interface RejectSupportReportRequest {
  adminNote: string;
}
