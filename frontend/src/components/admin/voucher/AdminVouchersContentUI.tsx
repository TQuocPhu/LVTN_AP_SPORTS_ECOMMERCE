import React from 'react';
import Link from 'next/link';
import { Tag, RefreshCw, BarChart3 } from 'lucide-react';
import { useAdminVouchers } from '@/hooks/useAdminVouchers';
import { VoucherFilterBar } from './VoucherFilterBar';
import { VoucherTable } from './VoucherTable';
import { VoucherFormModal } from './VoucherFormModal';
import { VoucherDeleteModal } from './VoucherDeleteModal';
import { VoucherDetailModal } from './VoucherDetailModal';
import { AdminExportExcelButton } from '@/components/admin/common/AdminExportExcelButton';

/**
 * Component AdminVouchersContentUI: Giao diện quản lý Voucher phía Admin (Giao diện chuẩn Admin cố định).
 * Tuân thủ quy chuẩn 4 tầng của dự án, sử dụng useAdminVouchers hook để lấy dữ liệu & điều khiển modal.
 */
export const AdminVouchersContentUI: React.FC = () => {
  const {
    filters,
    pageData,
    isLoading,
    isFormModalOpen,
    isDeleteModalOpen,
    isDetailModalOpen,
    editingVoucher,
    deletingVoucher,
    viewingVoucher,
    voucherDetail,
    isLoadingDetail,
    isSubmitting,
    handleKeywordChange,
    handleTypeChange,
    handleStatusChange,
    handleCategoryScopeChange,
    handleSortChange,
    handlePageChange,
    handleOpenCreateModal,
    handleOpenDetailModal,
    handleOpenEditModal,
    handleOpenDeleteModal,
    handleCloseModals,
    handleSubmitForm,
    handleToggleStatus,
    handleDeleteConfirm,
    isExporting,
    handleExportExcel,
    refresh,
  } = useAdminVouchers();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/10 text-amber-600 rounded-xl">
              <Tag className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Quản Lý Mã Giảm Giá & Voucher
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Thiết lập chương trình khuyến mãi, mã giảm tiền cố định, giảm % hoặc miễn phí vận chuyển cho hệ thống AP Sports.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/vouchers/reports"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors shadow-xs"
          >
            <BarChart3 className="w-4 h-4 text-amber-400" />
            <span>Thống Kê Mã Giảm Giá</span>
          </Link>
          <AdminExportExcelButton
            onClick={handleExportExcel}
            isExporting={isExporting}
            disabled={isLoading}
          />
          <button
            onClick={() => refresh()}
            disabled={isLoading}
            className="p-2.5 text-slate-600 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Thanh Tìm Kiếm, Lọc & Sắp Xếp */}
      <VoucherFilterBar
        filters={filters}
        onKeywordChange={handleKeywordChange}
        onTypeChange={handleTypeChange}
        onStatusChange={handleStatusChange}
        onCategoryScopeChange={handleCategoryScopeChange}
        onSortChange={handleSortChange}
        onOpenCreateModal={handleOpenCreateModal}
      />

      {/* Bảng Dữ Liệu Voucher & Phân Trang */}
      <VoucherTable
        pageData={pageData}
        isLoading={isLoading}
        onViewDetail={handleOpenDetailModal}
        onEdit={handleOpenEditModal}
        onDelete={handleOpenDeleteModal}
        onToggleStatus={handleToggleStatus}
        onPageChange={handlePageChange}
      />

      {/* Modal Xem Chi Tiết Voucher & Đơn Áp Dụng */}
      <VoucherDetailModal
        isOpen={isDetailModalOpen}
        viewingVoucher={viewingVoucher}
        voucherDetail={voucherDetail}
        isLoading={isLoadingDetail}
        onClose={handleCloseModals}
        onEdit={handleOpenEditModal}
      />

      {/* Modal Thêm mới / Chỉnh sửa */}
      <VoucherFormModal
        isOpen={isFormModalOpen}
        editingVoucher={editingVoucher}
        isSubmitting={isSubmitting}
        onClose={handleCloseModals}
        onSubmit={handleSubmitForm}
      />

      {/* Modal Xác Nhận Xóa */}
      <VoucherDeleteModal
        isOpen={isDeleteModalOpen}
        deletingVoucher={deletingVoucher}
        isSubmitting={isSubmitting}
        onClose={handleCloseModals}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
};
