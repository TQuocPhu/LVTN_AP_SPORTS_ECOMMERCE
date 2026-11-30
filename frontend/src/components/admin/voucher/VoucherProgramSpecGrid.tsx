'use client';

import React from 'react';
import {
  FileText,
  Hash,
  Layers,
  ShieldCheck,
  Sparkles,
  Ticket,
  TrendingDown,
  UserCheck,
  Wallet,
} from 'lucide-react';

export interface VoucherProgramSpecData {
  idLabel: string;
  code: string;
  typeLabel: string;
  formattedValue: string;
  formattedMaxDiscount: string;
  formattedMinOrder: string;
  scopeLabel: string;
  formattedUsageLimit: string;
  usedCountLabel: string;
  userLimitLabel: string;
  isActivated: boolean;
  isExpired: boolean;
  statusKey: string;
  activationLabel: string;
  operationalLabel: string;
  startsAtLabel: string;
  expiresAtLabel: string;
  createdAtLabel: string;
  updatedAtLabel: string;
}

interface VoucherProgramSpecGridProps {
  spec: VoucherProgramSpecData;
}

/**
 * Component VoucherProgramSpecGrid: Hiển thị đầy đủ các thông số cấu hình & quy tắc chương trình
 * lấy trực tiếp từ dữ liệu hệ thống, trình bày bằng ngôn ngữ quản trị thân thiện với CEO.
 * Tuân thủ Light Mode Admin UI, không chứa state hay logic nghiệp vụ.
 */
export const VoucherProgramSpecGrid: React.FC<VoucherProgramSpecGridProps> = ({ spec }) => {
  const specRows = [
    {
      label: 'Mã định danh hệ thống',
      value: spec.idLabel,
      icon: Hash,
      accent: 'text-slate-600',
    },
    {
      label: 'Hình thức ưu đãi',
      value: spec.typeLabel,
      icon: Sparkles,
      accent: 'text-amber-600',
    },
    {
      label: 'Giá trị ưu đãi gốc',
      value: spec.formattedValue,
      icon: TrendingDown,
      accent: 'text-orange-600 font-extrabold',
    },
    {
      label: 'Mức giảm tối đa / đơn',
      value: spec.formattedMaxDiscount,
      icon: ShieldCheck,
      accent: 'text-slate-800',
    },
    {
      label: 'Đơn hàng tối thiểu',
      value: spec.formattedMinOrder,
      icon: Wallet,
      accent: 'text-slate-800',
    },
    {
      label: 'Phạm vi áp dụng',
      value: spec.scopeLabel,
      icon: Layers,
      accent: 'text-sky-700 font-semibold',
    },
    {
      label: 'Tổng lượt phát hành',
      value: spec.formattedUsageLimit,
      icon: Ticket,
      accent: 'text-slate-800',
    },
    {
      label: 'Đã sử dụng / Giới hạn khách',
      value: `${spec.usedCountLabel} • ${spec.userLimitLabel}`,
      icon: UserCheck,
      accent: 'text-slate-800',
    },
    // Khi mã đã hết hạn, ẩn dòng "Tình trạng kích hoạt" để tránh gây hiểu nhầm cho quản trị viên
    ...(!spec.isExpired
      ? [
          {
            label: 'Tình trạng kích hoạt',
            value: spec.activationLabel,
            icon: FileText,
            accent: spec.isActivated
              ? 'text-emerald-700 font-semibold'
              : 'text-rose-600 font-semibold',
          },
        ]
      : []),
  ];

  // Màu badge trạng thái nổi bật cho CEO dễ quan sát ngay
  const statusBadgeClass =
    spec.isExpired || spec.statusKey === 'expired'
      ? 'bg-rose-100 text-rose-700 border-rose-200'
      : spec.statusKey === 'scheduled'
      ? 'bg-amber-100 text-amber-800 border-amber-200'
      : !spec.isActivated || spec.statusKey === 'disabled'
      ? 'bg-slate-200 text-slate-700 border-slate-300'
      : 'bg-emerald-100 text-emerald-800 border-emerald-200';

  const gridColsClass =
    specRows.length % 3 === 0 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-4';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-black uppercase tracking-wider text-slate-700">
          Thông Số Cấu Hình & Quy Tắc Chương Trình
        </span>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <span>Trạng thái:</span>
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadgeClass}`}
          >
            {spec.operationalLabel}
          </span>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${gridColsClass} divide-y sm:divide-y-0 sm:gap-px bg-slate-100`}>
        {specRows.map((item) => {
          const IconComponent = item.icon;
          return (
            <div key={item.label} className="bg-white p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <IconComponent className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{item.label}</span>
              </div>
              <div className={`text-xs font-bold pl-5 ${item.accent}`}>{item.value}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
