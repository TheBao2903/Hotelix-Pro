import React from 'react';
import { Modal, Button, Tag, Divider } from 'antd';
import { Copy, KeyRound, Printer, CheckCircle2, Wifi } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

export interface CredentialHandoffData {
  kind: 'pin' | 'password';
  title: string;
  subtitle?: string;
  credentialLabel: string;
  credentialValue: string;
  roomLabel?: string;
  guestOrStaffName?: string;
  username?: string;
  wifiSsid?: string;
  wifiPassword?: string;
  note?: string;
}

interface CredentialHandoffModalProps {
  data: CredentialHandoffData | null;
  onClose: () => void;
}

export const CredentialHandoffModal: React.FC<CredentialHandoffModalProps> = ({ data, onClose }) => {
  const { showToast } = useToast();

  const copyValue = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    showToast('success', `Đã sao chép ${label}`);
  };

  const copyFullMessage = () => {
    if (!data) return;
    const lines =
      data.kind === 'pin'
        ? [
            `Hotelix Đà Lạt — Chào mừng quý khách ${data.guestOrStaffName || ''}`.trim(),
            data.roomLabel ? `Phòng lưu trú: ${data.roomLabel}` : '',
            `Mã PIN mở dịch vụ QR tại phòng: ${data.credentialValue}`,
            data.wifiSsid ? `Wi-Fi: ${data.wifiSsid}${data.wifiPassword ? ` / MK: ${data.wifiPassword}` : ''}` : '',
          ].filter(Boolean)
        : [
            `Tài khoản Quản trị Hotelix Đà Lạt`,
            data.guestOrStaffName ? `Nhân sự: ${data.guestOrStaffName}` : '',
            data.username ? `Tên đăng nhập: ${data.username}` : '',
            `Mật khẩu tạm: ${data.credentialValue}`,
          ].filter(Boolean);
    copyValue(lines.join('\n'), 'thông tin bàn giao');
  };

  return (
    <Modal
      open={Boolean(data)}
      onCancel={onClose}
      width={460}
      title={
        <span className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <span>{data?.title || 'Thông tin bàn giao'}</span>
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button icon={<Copy className="w-3.5 h-3.5" />} onClick={copyFullMessage}>
              Sao chép tất cả
            </Button>
            {data?.kind === 'pin' && (
              <Button icon={<Printer className="w-3.5 h-3.5" />} onClick={() => window.print()}>
                In phiếu
              </Button>
            )}
          </div>
          <Button type="primary" onClick={onClose}>
            Đã bàn giao / Đóng
          </Button>
        </div>
      }
    >
      {data && (
        <div className="space-y-4 pt-2 print-card">
          {data.subtitle && (
            <p className="text-xs text-slate-600 dark:text-slate-300 m-0">{data.subtitle}</p>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 text-center space-y-2">
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <KeyRound className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{data.credentialLabel}</span>
            </div>
            <div className="font-mono text-3xl font-bold tracking-[0.22em] text-slate-900 dark:text-white tabular-nums select-all">
              {data.credentialValue}
            </div>
            <Button
              size="small"
              icon={<Copy className="w-3.5 h-3.5" />}
              onClick={() => copyValue(data.credentialValue, data.credentialLabel.toLowerCase())}
            >
              Sao chép mã
            </Button>
          </div>

          <div className="space-y-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 p-3">
            {data.roomLabel && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Phòng lưu trú</span>
                <Tag color="geekblue" className="m-0 font-semibold">{data.roomLabel}</Tag>
              </div>
            )}
            {data.guestOrStaffName && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {data.kind === 'pin' ? 'Khách lưu trú' : 'Nhân sự'}
                </span>
                <strong className="text-slate-800 dark:text-slate-100">{data.guestOrStaffName}</strong>
              </div>
            )}
            {data.username && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Tên đăng nhập</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">{data.username}</span>
              </div>
            )}
            {data.wifiSsid && (
              <>
                <Divider className="my-2" />
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Wifi className="w-3.5 h-3.5" /> Wi-Fi khách sạn
                  </span>
                  <span className="font-mono text-slate-800 dark:text-slate-100">
                    {data.wifiSsid}{data.wifiPassword ? ` · ${data.wifiPassword}` : ''}
                  </span>
                </div>
              </>
            )}
          </div>

          {data.note && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 m-0">{data.note}</p>
          )}
        </div>
      )}
    </Modal>
  );
};
