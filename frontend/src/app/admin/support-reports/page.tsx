import { Metadata } from 'next';
import { SupportReportsContentUI } from '@/components/admin/support-chat/SupportReportsContentUI';

export const metadata: Metadata = {
  title: 'Báo Cáo Vi Phạm Khách Hàng | AP Sports Admin',
  description:
    'Theo dõi và thẩm tra các báo cáo vi phạm tiêu chuẩn cộng đồng từ tổng đài hỗ trợ trực tuyến AP Sports.',
};

export default function AdminSupportReportsPage() {
  return <SupportReportsContentUI />;
}
