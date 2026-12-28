import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Dropdown, Popover, Checkbox, Button, Tooltip } from 'antd';
import type { ColumnsType, ColumnType } from 'antd/es/table';
import { SlidersHorizontal, Scaling, RotateCcw, Check } from 'lucide-react';

export type TableSize = 'small' | 'middle' | 'large';

export interface TableColumnMeta {
  key: string;
  title: string;
  visible: boolean;
  permanent: boolean;
}

export interface UseTableSettingsOptions<T> {
  tableKey: string;
  columns: ColumnsType<T>;
  defaultSize?: TableSize;
  permanentKeys?: string[];
}

export interface UseTableSettingsReturn<T> {
  size: TableSize;
  setSize: (size: TableSize) => void;
  columns: ColumnsType<T>;
  columnMetas: TableColumnMeta[];
  toggleColumn: (key: string) => void;
  resetColumns: () => void;
}

const STORAGE_PREFIX = 'hotelix_table_';
const DEFAULT_PERMANENT_KEYS = ['action', 'actions'];

function getColumnTitleString(title: unknown, fallbackKey: string): string {
  if (typeof title === 'string') return title;
  if (typeof title === 'number') return String(title);
  if (React.isValidElement(title)) {
    const props = title.props as { children?: unknown };
    if (typeof props?.children === 'string') return props.children;
  }
  return fallbackKey;
}

function readStoredSize(tableKey: string, defaultSize: TableSize): TableSize {
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}size_${tableKey}`);
    if (saved === 'small' || saved === 'middle' || saved === 'large') return saved;
  } catch {
    return defaultSize;
  }
  return defaultSize;
}

function readStoredHiddenKeys(tableKey: string): string[] {
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}cols_${tableKey}`);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    return [];
  }
  return [];
}

export function useTableSettings<T extends object>({
  tableKey,
  columns,
  defaultSize = 'middle',
  permanentKeys = DEFAULT_PERMANENT_KEYS,
}: UseTableSettingsOptions<T>): UseTableSettingsReturn<T> {
  const permanentSignature = permanentKeys.join('|');
  const stablePermanentKeys = useMemo(
    () => (permanentSignature ? permanentSignature.split('|') : []),
    [permanentSignature]
  );

  const [size, setSizeState] = useState<TableSize>(() => readStoredSize(tableKey, defaultSize));
  const [hiddenKeys, setHiddenKeys] = useState<string[]>(() => readStoredHiddenKeys(tableKey));

  useEffect(() => {
    setSizeState(readStoredSize(tableKey, defaultSize));
    setHiddenKeys(readStoredHiddenKeys(tableKey));
  }, [tableKey, defaultSize]);

  const setSize = useCallback(
    (newSize: TableSize) => {
      setSizeState(newSize);
      try {
        localStorage.setItem(`${STORAGE_PREFIX}size_${tableKey}`, newSize);
      } catch {
        return;
      }
    },
    [tableKey]
  );

  const persistHiddenKeys = useCallback(
    (keys: string[]) => {
      setHiddenKeys(keys);
      try {
        localStorage.setItem(`${STORAGE_PREFIX}cols_${tableKey}`, JSON.stringify(keys));
      } catch {
        return;
      }
    },
    [tableKey]
  );

  const toggleColumn = useCallback(
    (key: string) => {
      if (stablePermanentKeys.includes(key)) return;
      setHiddenKeys((prev) => {
        const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
        try {
          localStorage.setItem(`${STORAGE_PREFIX}cols_${tableKey}`, JSON.stringify(next));
        } catch {
          return next;
        }
        return next;
      });
    },
    [stablePermanentKeys, tableKey]
  );

  const resetColumns = useCallback(() => persistHiddenKeys([]), [persistHiddenKeys]);

  const columnMetas = useMemo<TableColumnMeta[]>(() => {
    return (columns as ColumnType<T>[]).map((col, idx) => {
      const key = String(col.key || col.dataIndex || `col_${idx}`);
      const title = getColumnTitleString(col.title, key);
      const permanent = stablePermanentKeys.includes(key);
      return { key, title, visible: permanent || !hiddenKeys.includes(key), permanent };
    });
  }, [columns, hiddenKeys, stablePermanentKeys]);

  const filteredColumns = useMemo<ColumnsType<T>>(() => {
    return (columns as ColumnType<T>[]).filter((col, idx) => {
      const key = String(col.key || col.dataIndex || `col_${idx}`);
      return stablePermanentKeys.includes(key) || !hiddenKeys.includes(key);
    });
  }, [columns, hiddenKeys, stablePermanentKeys]);

  return { size, setSize, columns: filteredColumns, columnMetas, toggleColumn, resetColumns };
}

export interface TableCustomizerProps {
  size: TableSize;
  onSizeChange: (size: TableSize) => void;
  columnMetas: TableColumnMeta[];
  onToggleColumn: (key: string) => void;
  onResetColumns: () => void;
  onReload?: () => void;
  loading?: boolean;
  className?: string;
}

export const TableCustomizer: React.FC<TableCustomizerProps> = ({
  size,
  onSizeChange,
  columnMetas,
  onToggleColumn,
  onResetColumns,
  onReload,
  loading = false,
  className = '',
}) => {
  const sizeMenuItems = [
    {
      key: 'large',
      label: (
        <div className="flex items-center justify-between gap-4 py-0.5 text-xs">
          <span>Mặc định (Rộng rãi)</span>
          {size === 'large' && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
        </div>
      ),
      onClick: () => onSizeChange('large'),
    },
    {
      key: 'middle',
      label: (
        <div className="flex items-center justify-between gap-4 py-0.5 text-xs">
          <span>Vừa phải (Tiêu chuẩn)</span>
          {size === 'middle' && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
        </div>
      ),
      onClick: () => onSizeChange('middle'),
    },
    {
      key: 'small',
      label: (
        <div className="flex items-center justify-between gap-4 py-0.5 text-xs">
          <span>Nhỏ gọn (Xem nhiều dòng)</span>
          {size === 'small' && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
        </div>
      ),
      onClick: () => onSizeChange('small'),
    },
  ];

  const columnFilterContent = (
    <div className="w-64 max-w-[90vw] p-1 space-y-2">
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
        <span className="font-semibold text-xs text-slate-800 dark:text-slate-200">Cài đặt hiển thị cột</span>
        <Button type="link" size="small" onClick={onResetColumns} className="text-xs p-0 h-auto">
          Đặt lại
        </Button>
      </div>
      <div className="max-h-64 overflow-y-auto space-y-1 pr-1 py-1">
        {columnMetas.map((col) => (
          <label
            key={col.key}
            className={`flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
              col.permanent ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <span className="text-xs text-slate-700 dark:text-slate-300 select-none">{col.title}</span>
            <Checkbox
              checked={col.visible}
              disabled={col.permanent}
              aria-label={`Hiển thị cột ${col.title}`}
              onChange={() => {
                if (!col.permanent) onToggleColumn(col.key);
              }}
            />
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <Tooltip title="Kích thước bảng">
        <Dropdown menu={{ items: sizeMenuItems }} trigger={['click']} placement="bottomRight">
          <Button
            size="small"
            aria-label="Kích thước bảng"
            className="flex items-center justify-center"
            icon={<Scaling className="w-3.5 h-3.5" />}
          />
        </Dropdown>
      </Tooltip>
      <Tooltip title="Cài đặt cột hiển thị">
        <Popover content={columnFilterContent} trigger={['click']} placement="bottomRight">
          <Button
            size="small"
            aria-label="Cài đặt cột hiển thị"
            className="flex items-center justify-center"
            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
          />
        </Popover>
      </Tooltip>
      {onReload && (
        <Tooltip title="Làm mới dữ liệu">
          <Button
            size="small"
            loading={loading}
            onClick={onReload}
            aria-label="Làm mới dữ liệu"
            className="flex items-center justify-center"
            icon={<RotateCcw className="w-3.5 h-3.5" />}
          />
        </Tooltip>
      )}
    </div>
  );
};
